import { connection, NextRequest, NextResponse } from "next/server";
import { StatutRDV } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DUREES_INTERVENTION } from "@/lib/constants";
import { ConfigurationArrivee } from "@prisma/client";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canCreateSavEmergency } from "@/modules/sav/services/permissions";
import { ACTIVE_INTERVENTION_STATUSES, ACTIVE_POINTAGE_STATUSES } from "@/lib/workshop-occupancy";

export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canCreateSavEmergency(auth.user.role)) {
      return NextResponse.json({ error: "Accès aux ressources de création réservé à l'accueil et aux responsables SAV." }, { status: 403 });
    }

    const configParam = request.nextUrl.searchParams.get("configurationArrivee") ?? "SOLO";
    if (!Object.values(ConfigurationArrivee).includes(configParam as ConfigurationArrivee)) {
      return NextResponse.json({ error: "Configuration invalide." }, { status: 400 });
    }

    const debut = new Date();
    const fin = new Date(debut.getTime() + DUREES_INTERVENTION.URGENCE * 60_000);
    const [traveesActives, mecaniciensActifs, rdvs, indisponibilites, pointages, reports] = await Promise.all([
      prisma.travee.findMany({
        where: {
          estActive: true,
          ...(configParam === "ATTELE" ? { accepteAttele: true } : {}),
        },
        orderBy: { nom: "asc" },
        select: { id: true, nom: true, accepteAttele: true, estActive: true, zones: { select: { type: true } } },
      }),
      prisma.mecanicien.findMany({
        where: { estActif: true, estDisponible: true },
        orderBy: { nom: "asc" },
        select: { id: true, nom: true, specialite: true, estActif: true, estDisponible: true },
      }),
      prisma.rendezVous.findMany({
        where: {
          OR: [
            { statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] }, dateDebut: { lt: fin }, dateFin: { gt: debut } },
            { statut: { in: ACTIVE_INTERVENTION_STATUSES } },
            { pointagesZone: { some: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } } } },
          ],
        },
        select: {
          traveeId: true, mecanicienId: true, statut: true, dateDebut: true, dateFin: true,
          pointagesZone: { where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } }, select: { id: true }, take: 1 },
        },
      }),
      prisma.indisponibiliteMecanicien.findMany({
        where: { dateDebut: { lt: fin }, dateFin: { gt: debut } },
        select: { mecanicienId: true },
      }),
      prisma.pointageZone.findMany({
        where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] }, zone: { traveeId: { not: null } } },
        select: { zone: { select: { traveeId: true } } },
      }),
      prisma.reportPlanning.findMany({
        where: { statut: "RESERVE", dateDebut: { lt: fin }, dateFin: { gt: debut } },
        select: { traveeId: true, mecanicienId: true },
      }),
    ]);

    const traveesOccupees = new Set([
      ...rdvs.filter((rdv) =>
        ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) ||
        rdv.pointagesZone.length > 0 ||
        (rdv.statut === StatutRDV.CONFIRME || rdv.statut === StatutRDV.ARRIVE) &&
          rdv.dateDebut < fin && rdv.dateFin > debut
      ).map((rdv) => rdv.traveeId),
      ...pointages.map((pointage) => pointage.zone.traveeId),
      ...reports.map((report) => report.traveeId),
    ]);
    const mecaniciensOccupes = new Set([
      ...rdvs.filter((rdv) => ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) ||
        rdv.pointagesZone.length > 0 || (rdv.dateDebut < fin && rdv.dateFin > debut)).map((rdv) => rdv.mecanicienId),
      ...reports.map((report) => report.mecanicienId),
    ].filter(Boolean));
    const mecaniciensIndisponibles = new Set(indisponibilites.map((absence) => absence.mecanicienId));
    return NextResponse.json({
      debut: debut.toISOString(),
      fin: fin.toISOString(),
      traveesLibres: traveesActives.filter((travee) => !traveesOccupees.has(travee.id))
        .map(({ zones, ...travee }) => ({ ...travee, type: zones[0]?.type === "FOSSE" ? "FOSSE" : "POSTE" })),
      mecaniciens: mecaniciensActifs.filter((mecanicien) =>
        !mecaniciensOccupes.has(mecanicien.id) && !mecaniciensIndisponibles.has(mecanicien.id)
      ),
    });
  } catch (error) {
    console.error("Erreur GET /api/sav/rdv/resources:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des ressources disponibles." },
      { status: 500 }
    );
  }
}
