import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { StatutRDV } from "@prisma/client";
import {
  notifierCamionPret,
  notifierCloture,
} from "@/lib/notifications/notification-service";

const StatutSchema = z.object({
  rdvId: z.string().min(1),
  nouveauStatut: z.nativeEnum(StatutRDV),
});

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = StatutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Paramètres invalides." },
        { status: 400 }
      );
    }

    const { rdvId, nouveauStatut } = parsed.data;

    const rdv = await prisma.rendezVous.update({
      where: { id: rdvId },
      data: { statut: nouveauStatut },
      include: {
        client: true,
        camion: true,
        travee: true,
        mecanicien: true,
      },
    });

    if (nouveauStatut === StatutRDV.PRET_RETRAIT) {
      await notifierCamionPret(rdv.id);
    } else if (nouveauStatut === StatutRDV.CLOTURE) {
      await notifierCloture(rdv.id);
    }

    return NextResponse.json({ success: true, rdv });
  } catch (error) {
    console.error("Erreur PATCH /api/atelier/statut:", error);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour du statut." },
      { status: 500 }
    );
  }
}
