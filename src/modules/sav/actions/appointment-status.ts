import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { Prisma, StatutRDV } from "@prisma/client";
import {
  notifierCamionPret,
  notifierCloture,
} from "@/lib/notifications/notification-service";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canManageSavAppointments } from "@/modules/sav/services/permissions";

const StatutSchema = z.object({
  rdvId: z.string().min(1),
  nouveauStatut: z.nativeEnum(StatutRDV),
});

const TRANSITIONS: Record<StatutRDV, StatutRDV[]> = {
  CONFIRME: [StatutRDV.ARRIVE, StatutRDV.ANNULE],
  ARRIVE: [StatutRDV.EN_COURS, StatutRDV.ANNULE],
  EN_COURS: [StatutRDV.PRET_RETRAIT, StatutRDV.ANNULE],
  EN_COURS_ATELIER: [StatutRDV.TERMINE_ATELIER],
  PRET_RETRAIT: [StatutRDV.CLOTURE, StatutRDV.ANNULE],
  CLOTURE: [],
  TERMINE_ATELIER: [StatutRDV.PRET_RETRAIT, StatutRDV.CLOTURE],
  ANNULE: [],
};

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    const parsed = StatutSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Paramètres invalides." },
        { status: 400 }
      );
    }

    const { rdvId, nouveauStatut } = parsed.data;
    if (!canManageSavAppointments(auth.user.role)) {
      return NextResponse.json(
        { error: "Modification réservée à l'accueil et aux responsables SAV." },
        { status: 403 }
      );
    }

    const rdv = await prisma.$transaction(async (tx) => {
      const current = await tx.rendezVous.findUnique({ where: { id: rdvId } });
      if (!current) throw new Error("RDV_INCONNU");
      if (!TRANSITIONS[current.statut].includes(nouveauStatut)) {
        throw new Error("TRANSITION_STATUT_INVALIDE");
      }

      return tx.rendezVous.update({
        where: { id: current.id },
        data: {
          statut: nouveauStatut,
          ...(nouveauStatut === StatutRDV.ARRIVE && !current.heureArriveeAtelier
            ? { heureArriveeAtelier: new Date() }
            : {}),
        },
        include: {
          client: true,
          camion: true,
          travee: true,
          mecanicien: true,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (nouveauStatut === StatutRDV.PRET_RETRAIT) {
      await notifierCamionPret(rdv.id);
    } else if (nouveauStatut === StatutRDV.CLOTURE) {
      await notifierCloture(rdv.id);
    }

    return NextResponse.json({ success: true, rdv });
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "TRANSITION_STATUT_INVALIDE") {
      return NextResponse.json(
        { error: "Cette transition de statut n'est pas autorisée." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Le dossier a été modifié simultanément. Actualisez le planning." },
        { status: 409 }
      );
    }
    console.error("Erreur PATCH /api/sav/rdv/statut:", error);
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour du statut." },
      { status: 500 }
    );
  }
}
