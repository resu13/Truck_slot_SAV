import { NextRequest, NextResponse } from "next/server";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  buildHistoriqueWhere,
  formatCsvCell,
  formatCsvDate,
  parseHistoriqueFilters,
} from "@/lib/atelier/historique";
import { prisma } from "@/lib/prisma";
import { STATUTS_LABELS, TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";

const CSV_HEADERS = [
  "Ticket",
  "Date",
  "Heure",
  "Societe",
  "Chauffeur",
  "Telephone",
  "Email",
  "Immatriculation",
  "VIN",
  "Gamme_MAN",
  "Configuration",
  "Prise_En_Charge",
  "Type_Intervention",
  "Travee",
  "Mecanicien",
  "Statut",
  "Note_Globale",
  "Commentaire_Client",
];

const CONTRAT_LABELS: Record<string, string> = {
  GARANTIE_CONSTRUCTEUR: "Garantie constructeur",
  CONTRAT_SERVICECARE: "Contrat ServiceCare",
  HORS_GARANTIE: "Hors garantie",
};

export async function GET(request: NextRequest) {
  const { user, response } = await getAtelierApiUser(request);
  if (response) return response;
  if (!user || !hasAtelierManagementAccess(user.role)) {
    return NextResponse.json({ error: "Accès à l’historique réservé aux responsables atelier." }, { status: 403 });
  }

  const parsedFilters = parseHistoriqueFilters(request.nextUrl.searchParams);
  if (!parsedFilters.success) {
    return NextResponse.json({ error: parsedFilters.message }, { status: 400 });
  }

  try {
    const rdvs = await prisma.rendezVous.findMany({
      where: buildHistoriqueWhere(parsedFilters.data),
      include: {
        client: {
          select: {
            raisonSociale: true,
            chauffeurNom: true,
            chauffeurTel: true,
            gestionnaireTel: true,
            gestionnaireEmail: true,
            typeContrat: true,
          },
        },
        camion: { select: { immatriculation: true, vin: true, modele: true } },
        travee: { select: { nom: true } },
        mecanicien: { select: { nom: true } },
        enqueteSatisfaction: { select: { noteGlobale: true, commentaire: true } },
      },
      orderBy: [{ dateDebut: "desc" }, { numeroTicket: "desc" }],
    });

    const lines = [
      CSV_HEADERS.map(formatCsvCell).join(";"),
      ...rdvs.map((rdv) => [
        rdv.numeroTicket,
        formatCsvDate(rdv.dateDebut, { day: "2-digit", month: "2-digit", year: "numeric" }),
        formatCsvDate(rdv.dateDebut, { hour: "2-digit", minute: "2-digit" }),
        rdv.client.raisonSociale,
        rdv.client.chauffeurNom,
        rdv.client.chauffeurTel || rdv.client.gestionnaireTel,
        rdv.client.gestionnaireEmail,
        rdv.camion.immatriculation,
        rdv.camion.vin,
        rdv.camion.modele,
        rdv.configurationArrivee,
        CONTRAT_LABELS[rdv.client.typeContrat] ?? rdv.client.typeContrat,
        TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention,
        rdv.travee?.nom,
        rdv.mecanicien?.nom,
        STATUTS_LABELS[rdv.statut] ?? rdv.statut,
        rdv.enqueteSatisfaction?.noteGlobale,
        rdv.enqueteSatisfaction?.commentaire,
      ].map(formatCsvCell).join(";")),
    ];
    const csv = `\uFEFF${lines.join("\r\n")}`;
    const dateSuffix = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="historique-rendez-vous-${dateSuffix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Erreur d'export de l'historique atelier:", error);
    return NextResponse.json({ error: "Impossible de générer l'export." }, { status: 500 });
  }
}
