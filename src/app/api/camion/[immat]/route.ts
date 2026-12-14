import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ immat: string }> }
) {
  try {
    const { immat } = await context.params;
    const immatNorm = decodeURIComponent(immat).trim().toUpperCase();

    if (!immatNorm) {
      return NextResponse.json({ found: false });
    }

    const camion = await prisma.camion.findFirst({
      where: {
        immatriculation: {
          equals: immatNorm,
          mode: "insensitive",
        },
      },
      select: {
        id: true,
        immatriculation: true,
        vin: true,
        marque: true,
        modele: true,
        kilometrage: true,
        longueurType: true,
        client: {
          select: {
            id: true,
            raisonSociale: true,
            typeContrat: true,
          },
        },
      },
    });

    if (!camion) {
      return NextResponse.json({ found: false });
    }

    return NextResponse.json({
      found: true,
      camion,
      client: camion.client,
    });
  } catch (error) {
    console.error("Erreur GET /api/camion/[immat]:", error);
    return NextResponse.json(
      { error: "Erreur lors de la recherche du véhicule." },
      { status: 500 }
    );
  }
}
