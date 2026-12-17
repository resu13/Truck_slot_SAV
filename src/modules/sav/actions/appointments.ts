import { connection, NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { reserverReportsPlanning } from "@/lib/planning-reports";
import { ACTIVE_POINTAGE_STATUSES } from "@/lib/workshop-occupancy";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  canAccessSavSection,
  canManageSavAppointments,
} from "@/modules/sav/services/permissions";

const rdvSelect = {
  id: true, numeroTicket: true, numeroBonCommande: true, typeIntervention: true,
  descriptionPanne: true, configurationArrivee: true, dateDebut: true, dateFin: true,
  dureeMinutes: true, statut: true, tokenAnnulation: true, kilometrageAuRdv: true,
  traveeId: true, mecanicienId: true,
  client: { select: {
    id: true, raisonSociale: true, ice: true, gestionnaireNom: true, gestionnaireEmail: true,
    gestionnaireTel: true, chauffeurNom: true, chauffeurTel: true, typeContrat: true,
  } },
  camion: { select: { id: true, immatriculation: true, marque: true, modele: true, vin: true, kilometrage: true } },
  travee: { select: { id: true, nom: true, accepteAttele: true, estActive: true } },
  mecanicien: { select: { id: true, nom: true, specialite: true, estActif: true, estDisponible: true } },
} satisfies Prisma.RendezVousSelect;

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

    const [travees, zones, rdvs, mecaniciens, reports, pointagesActifs] = await Promise.all([
      prisma.travee.findMany({
        where: { estActive: true },
        orderBy: { nom: "asc" },
        select: { id: true, nom: true, accepteAttele: true, estActive: true },
      }),
      prisma.zoneAtelier.findMany({
        where: { active: true, type: { in: ["POSTE", "FOSSE"] } },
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
      dateParam >= formatDateLocale(new Date())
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
    return NextResponse.json({ travees, zones, rdvs: responseRdvs, mecaniciens, reports: responseReports, pointagesActifs });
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
