import { connection, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  canAccessSavSection,
  canManageSavAppointments,
} from "@/modules/sav/services/permissions";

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

    const [travees, rdvs, mecaniciens] = await Promise.all([
      prisma.travee.findMany({
        where: { estActive: true },
        orderBy: { nom: "asc" },
        select: { id: true, nom: true, accepteAttele: true, estActive: true },
      }),
      prisma.rendezVous.findMany({
        where: {
          dateDebut: { lt: lendemain },
          dateFin: { gt: debutJour },
        },
        select: {
          id: true,
          numeroTicket: true,
          numeroBonCommande: true,
          typeIntervention: true,
          descriptionPanne: true,
          configurationArrivee: true,
          dateDebut: true,
          dateFin: true,
          dureeMinutes: true,
          statut: true,
          tokenAnnulation: true,
          kilometrageAuRdv: true,
          traveeId: true,
          mecanicienId: true,
          client: {
            select: {
              id: true,
              raisonSociale: true,
              ice: true,
              gestionnaireNom: true,
              gestionnaireEmail: true,
              gestionnaireTel: true,
              chauffeurNom: true,
              chauffeurTel: true,
              typeContrat: true,
            },
          },
          camion: {
            select: {
              id: true,
              immatriculation: true,
              marque: true,
              modele: true,
              vin: true,
              kilometrage: true,
            },
          },
          travee: {
            select: { id: true, nom: true, accepteAttele: true, estActive: true },
          },
          mecanicien: {
            select: {
              id: true,
              nom: true,
              specialite: true,
              estActif: true,
              estDisponible: true,
            },
          },
        },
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
    ]);

    const responseRdvs = canManageSavAppointments(auth.user.role)
      ? rdvs
      : rdvs.map(({ tokenAnnulation: _tokenAnnulation, ...rdv }) => rdv);

    return NextResponse.json({ travees, rdvs: responseRdvs, mecaniciens });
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
