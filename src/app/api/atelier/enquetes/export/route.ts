import { NextRequest, NextResponse } from "next/server";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  buildEnquetesWhere,
  parseEnqueteFilters,
} from "@/lib/atelier/enquetes";
import { formatCsvCell, formatCsvDate } from "@/lib/atelier/historique";
import { prisma } from "@/lib/prisma";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";

const CSV_HEADERS = [
  "Ticket",
  "Date_Enquete",
  "Immatriculation",
  "Gamme_MAN",
  "Travee",
  "Mecanicien",
  "Note_Globale",
  "Note_Accueil",
  "Note_Delai",
  "Note_Qualite_Intervention",
  "Recommande_Atelier",
  "Commentaire_Client",
];

export async function GET(request: NextRequest) {
  const { user, response } = await getAtelierApiUser(request);
  if (response) return response;
  if (!user || !hasAtelierManagementAccess(user.role)) {
    return NextResponse.json({ error: "Accès réservé aux responsables atelier." }, { status: 403 });
  }

  const parsedFilters = parseEnqueteFilters(request.nextUrl.searchParams);
  if (!parsedFilters.success) {
    return NextResponse.json({ error: parsedFilters.message }, { status: 400 });
  }

  try {
    const surveys = await prisma.enqueteSatisfaction.findMany({
      where: buildEnquetesWhere(parsedFilters.data),
      include: {
        rendezVous: {
          select: {
            numeroTicket: true,
            camion: { select: { immatriculation: true, modele: true } },
            travee: { select: { nom: true } },
            mecanicien: { select: { nom: true } },
          },
        },
      },
      orderBy: { soumisLe: "desc" },
    });

    const lines = [
      CSV_HEADERS.map(formatCsvCell).join(";"),
      ...surveys.map((survey) => [
        survey.rendezVous.numeroTicket,
        formatCsvDate(survey.soumisLe, { day: "2-digit", month: "2-digit", year: "numeric" }),
        survey.rendezVous.camion.immatriculation,
        survey.rendezVous.camion.modele,
        survey.rendezVous.travee?.nom,
        survey.rendezVous.mecanicien?.nom,
        survey.noteGlobale,
        survey.noteAccueil,
        survey.noteDelai,
        survey.noteQualiteIntervention,
        survey.recommandeAtelier ? "Oui" : "Non",
        survey.commentaire,
      ].map(formatCsvCell).join(";")),
    ];
    const csv = `\uFEFF${lines.join("\r\n")}`;
    const dateSuffix = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="enquetes-satisfaction-${dateSuffix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Erreur d'export des enquêtes de satisfaction:", error);
    return NextResponse.json({ error: "Impossible de générer l'export." }, { status: 500 });
  }
}
