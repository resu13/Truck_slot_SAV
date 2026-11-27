import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { StatutRDV } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const rdv = await prisma.rendezVous.findUnique({
    where: { tokenAnnulation: token },
    include: {
      client: true,
      camion: true,
      travee: true,
      mecanicien: true,
    },
  });

  if (!rdv) {
    return NextResponse.json({ error: "Rendez-vous introuvable" }, { status: 404 });
  }

  return NextResponse.json({ rdv });
}

export async function PATCH(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const rdv = await prisma.rendezVous.findUnique({
      where: { tokenAnnulation: token },
    });

    if (!rdv) {
      return NextResponse.json({ error: "Rendez-vous introuvable." }, { status: 404 });
    }

    if (rdv.statut !== StatutRDV.CONFIRME) {
      return NextResponse.json(
        { error: "Ce rendez-vous ne peut plus être annulé (statut actuel : " + rdv.statut + ")." },
        { status: 400 }
      );
    }

    // Règle : annulation possible jusqu'à la veille (24h avant)
    const limiteAnnulation = new Date(rdv.dateDebut.getTime() - 24 * 60 * 60 * 1000);
    if (new Date() > limiteAnnulation) {
      return NextResponse.json(
        {
          error:
            "L'annulation en ligne n'est plus possible à moins de 24h du rendez-vous. Veuillez contacter l'atelier.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.rendezVous.update({
      where: { id: rdv.id },
      data: { statut: StatutRDV.ANNULE },
    });

    return NextResponse.json({ success: true, rdv: updated });
  } catch (error) {
    console.error("Erreur PATCH /api/rdv/[token]:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'annulation." },
      { status: 500 }
    );
  }
}
