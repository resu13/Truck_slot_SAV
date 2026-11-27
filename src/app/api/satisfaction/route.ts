import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const SatisfactionSchema = z.object({
  token: z.string().min(1),
  note: z.number().int().min(1).max(5),
  commentaire: z.string().max(1000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = SatisfactionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const rdv = await prisma.rendezVous.findUnique({
      where: { tokenAnnulation: parsed.data.token },
      include: { client: true },
    });

    if (!rdv) {
      return NextResponse.json(
        { error: "Rendez-vous introuvable" },
        { status: 404 }
      );
    }

    await prisma.notificationLog.create({
      data: {
        rendezVousId: rdv.id,
        type: "SATISFACTION",
        destinataire: rdv.client.gestionnaireEmail,
        sujet: `Note satisfaction : ${parsed.data.note}/5`,
        corps: parsed.data.commentaire?.trim() || "Aucun commentaire laissé.",
        statut: "ENVOYE",
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Erreur POST /api/satisfaction:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'enregistrement." },
      { status: 500 }
    );
  }
}
