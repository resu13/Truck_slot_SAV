import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { StatutRDV } from "@prisma/client";

export async function GET() {
  try {
    const maintenant = new Date();

    const [travees, rdvsEnCours, mecaniciens] = await Promise.all([
      prisma.travee.findMany({
        where: { estActive: true },
        orderBy: { nom: "asc" },
      }),
      prisma.rendezVous.findMany({
        where: {
          statut: { in: [StatutRDV.ARRIVE, StatutRDV.EN_COURS] },
          dateDebut: { lte: maintenant },
          dateFin: { gte: maintenant },
        },
        select: { traveeId: true, mecanicienId: true },
      }),
      prisma.mecanicien.findMany({
        where: { estDisponible: true },
        orderBy: { nom: "asc" },
      }),
    ]);

    const traveesOccupees = new Set(
      rdvsEnCours.map((r) => r.traveeId).filter(Boolean)
    );

    const traveesLibres = travees.filter((t) => !traveesOccupees.has(t.id));

    return NextResponse.json({
      traveesLibres: traveesLibres.length > 0 ? traveesLibres : travees,
      mecaniciens,
    });
  } catch (error) {
    console.error("Erreur GET /api/atelier/travees-libres:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement des travées libres." },
      { status: 500 }
    );
  }
}
