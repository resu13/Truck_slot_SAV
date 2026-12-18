import { connection, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rdvSelect } from "@/modules/sav/services/rdv-select";
import { reserverReportsPlanning } from "@/lib/planning-reports";
import { ACTIVE_POINTAGE_STATUSES, occupyingAppointments } from "@/lib/workshop-occupancy";
import { getWorkshopHours } from "@/lib/workshop-hours";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  canAccessSavSection,
  canEstimateSavPointages,
  canManageSavAppointments,
} from "@/modules/sav/services/permissions";
import { debutHistorique30Jours, deriveParGamme, passageDeriveSelect } from "@/modules/sav/services/historique-derive";

export async function POST(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canManageSavAppointments(auth.user.role)) {
      return NextResponse.json({ error: "Synchronisation réservée aux responsables et à l'accueil." }, { status: 403 });
    }

    const result = await reserverReportsPlanning();
    return NextResponse.json(
      { success: true, dejaEnCours: result.dejaEnCours },
      { status: result.dejaEnCours ? 202 : 200 }
    );
  } catch (error) {
    console.error("Erreur de synchronisation des suites du planning:", error);
    return NextResponse.json({ error: "Impossible de synchroniser les suites du planning." }, { status: 503 });
  }
}

export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canAccessSavSection(auth.user.role, "rdv")) {
      return NextResponse.json({ error: "Accès au planning SAV non autorisé." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date") ?? formatDateLocale(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return NextResponse.json({ error: "Date invalide." }, { status: 400 });
    }

    const debutJour = new Date(`${dateParam}T00:00:00`);
    const lendemain = new Date(debutJour);
    lendemain.setDate(lendemain.getDate() + 1);
    if (
      Number.isNaN(debutJour.getTime()) ||
      formatDateLocale(debutJour) !== dateParam
    ) {
      return NextResponse.json({ error: "Date invalide." }, { status: 400 });
    }

    const now = new Date();
    const debutHistorique = debutHistorique30Jours(now);
    const hours = getWorkshopHours(now);
    const withinHours = hours && now.getHours() >= hours.debut && now.getHours() < hours.fin;
    const instant = new Date(now.getTime() + 1);
    const [travees, zones, rdvs, mecaniciens, reports, pointagesActifs, traveesLibres, historique] = await Promise.all([
      prisma.travee.findMany({
        where: { estActive: true },
        orderBy: { nom: "asc" },
        select: { id: true, nom: true, accepteAttele: true, estActive: true, zones: { select: { type: true } } },
      }),
      prisma.zoneAtelier.findMany({
        where: { active: true, traveeId: null },
        orderBy: [{ type: "asc" }, { nom: "asc" }],
        select: { id: true, nom: true, type: true },
      }),
      prisma.rendezVous.findMany({
        where: {
          dateDebut: { lt: lendemain },
          dateFin: { gt: debutJour },
        },
        select: rdvSelect,
        orderBy: { dateDebut: "asc" },
      }),
      prisma.mecanicien.findMany({
        where: { estActif: true, estDisponible: true },
        orderBy: { nom: "asc" },
        select: {
          id: true,
          nom: true,
          specialite: true,
          estActif: true,
          estDisponible: true,
          indisponibilites: {
            where: { dateDebut: { lt: lendemain }, dateFin: { gt: debutJour } },
            select: { dateDebut: true, dateFin: true },
          },
        },
      }),
      prisma.reportPlanning.findMany({
        where: { statut: { not: "ANNULE" }, dateDebut: { lt: lendemain }, dateFin: { gt: debutJour } },
        include: {
          rendezVous: { select: rdvSelect },
          camion: { select: {
            id: true, immatriculation: true, marque: true, modele: true, longueurType: true,
            client: { select: { raisonSociale: true, typeContrat: true } },
          } },
          zone: { select: { id: true, nom: true, type: true } },
          mecanicien: { select: { id: true, nom: true } },
          pointage: { select: { typeIntervention: true } },
        },
        orderBy: { dateDebut: "asc" },
      }),
      auth.user.role !== "RECEPTIONNAIRE" && dateParam >= formatDateLocale(new Date())
        ? prisma.pointageZone.findMany({
            where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
            select: {
              id: true, rendezVousId: true, camionId: true, entreeAt: true, estimationCouranteMin: true, typeIntervention: true,
              zone: { select: { id: true, nom: true, type: true, traveeId: true } },
              camion: { select: {
                immatriculation: true, longueurType: true,
                client: { select: { typeContrat: true } },
              } },
              rendezVous: { select: {
                numeroTicket: true, configurationArrivee: true, statut: true, typeIntervention: true,
              } },
            },
            orderBy: { entreeAt: "asc" },
          })
        : Promise.resolve([]),
      dateParam === formatDateLocale(now) && withinHours
        ? prisma.travee.findMany({
            where: {
              estActive: true,
              rendezVous: { none: occupyingAppointments(now, instant) },
              reportsPlanning: { none: { statut: "RESERVE", dateDebut: { lt: instant }, dateFin: { gt: now } } },
              zones: { none: { OR: [
                { pointages: { some: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } } } },
                { reportsPlanning: { some: { statut: "RESERVE", dateDebut: { lt: instant }, dateFin: { gt: now } } } },
              ] } },
            },
            orderBy: { nom: "asc" },
            select: { id: true, nom: true, accepteAttele: true, estActive: true, zones: { select: { type: true } } },
          })
        : Promise.resolve(null),
      canEstimateSavPointages(auth.user.role)
        ? prisma.pointageZone.findMany({
            where: { sortieAt: { gte: debutHistorique, lte: now }, dureeReelleMin: { not: null } },
            select: passageDeriveSelect,
          })
        : Promise.resolve([]),
    ]);

    const responseRdvs = canManageSavAppointments(auth.user.role)
      ? rdvs
      : rdvs.map(({ tokenAnnulation: _tokenAnnulation, ...rdv }) => rdv);

    const responseReports = canManageSavAppointments(auth.user.role)
      ? reports
      : reports.map((report) => {
          if (!report.rendezVous) return report;
          const { tokenAnnulation: _tokenAnnulation, ...rdv } = report.rendezVous;
          return { ...report, rendezVous: rdv };
        });
    const reportsVisibles = auth.user.role === "RECEPTIONNAIRE"
      ? responseReports.map((report) => ({ ...report, pointageId: null, pointage: null }))
      : responseReports;
    return NextResponse.json({
      travees: travees.map(({ zones: linkedZones, ...travee }) => ({ ...travee, type: linkedZones[0]?.type === "FOSSE" ? "FOSSE" : "POSTE" })),
      zones, rdvs: responseRdvs, mecaniciens, reports: reportsVisibles, pointagesActifs,
      traveesLibres: traveesLibres?.map(({ zones: linkedZones, ...travee }) => ({ ...travee, type: linkedZones[0]?.type === "FOSSE" ? "FOSSE" : "POSTE" })) ?? null,
      ...(canEstimateSavPointages(auth.user.role) ? { deriveHistorique: deriveParGamme(historique) } : {}),
    });
  } catch (error) {
    console.error("Erreur GET /api/sav/rdv:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement du planning." },
      { status: 500 }
    );
  }
}

function formatDateLocale(date: Date): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}
