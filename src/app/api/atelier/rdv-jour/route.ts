import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { StatutRDV } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dateParam =
      searchParams.get("date") ?? new Date().toISOString().split("T")[0];

    const debutJour = new Date(`${dateParam}T00:00:00`);
    const finJour = new Date(`${dateParam}T23:59:59.999`);

    const [travees, rdvs, mecaniciens] = await Promise.all([
      prisma.travee.findMany({
        where: { estActive: true },
        orderBy: { nom: "asc" },
      }),
      prisma.rendezVous.findMany({
        where: {
          dateDebut: { gte: debutJour, lte: finJour },
          statut: { not: StatutRDV.ANNULE },
        },
        include: {
          client: true,
          camion: true,
          travee: true,
          mecanicien: true,
        },
        orderBy: { dateDebut: "asc" },
      }),
      prisma.mecanicien.findMany({
        where: { estDisponible: true },
        orderBy: { nom: "asc" },
      }),
    ]);

    return NextResponse.json({ travees, rdvs, mecaniciens });
  } catch (error) {
    console.error("Erreur GET /api/atelier/rdv-jour:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement du planning." },
      { status: 500 }
    );
  }
}
