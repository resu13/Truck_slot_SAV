import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutRDV } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canManageSavAppointments } from "@/modules/sav/services/permissions";

const AffectationSchema = z.object({
  rdvId: z.string().min(1),
  mecanicienId: z.string().min(1).nullable(),
});

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canManageSavAppointments(auth.user.role)) {
      return NextResponse.json({ error: "Affectation réservée à l'accueil et aux responsables SAV." }, { status: 403 });
    }

    const parsed = AffectationSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Données d'affectation invalides." }, { status: 400 });
    }

    const { rdvId, mecanicienId } = parsed.data;
    const rdv = await prisma.$transaction(async (tx) => {
      const current = await tx.rendezVous.findUnique({ where: { id: rdvId } });
      if (!current) throw new Error("RDV_INCONNU");
      if (
        current.statut === StatutRDV.PRET_RETRAIT ||
        current.statut === StatutRDV.CLOTURE ||
        current.statut === StatutRDV.ANNULE
      ) {
        throw new Error("AFFECTATION_FERMEE");
      }

      if (mecanicienId) {
        const mecanicien = await tx.mecanicien.findFirst({
          where: { id: mecanicienId, estActif: true, estDisponible: true },
          select: { id: true },
        });
        if (!mecanicien) throw new Error("TECHNICIEN_INDISPONIBLE");

        const [conflit, indisponibilite] = await Promise.all([
          tx.rendezVous.findFirst({
            where: {
              id: { not: current.id },
              mecanicienId,
              statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
              dateDebut: { lt: current.dateFin },
              dateFin: { gt: current.dateDebut },
            },
            select: { id: true },
          }),
          tx.indisponibiliteMecanicien.findFirst({
            where: {
              mecanicienId,
              dateDebut: { lt: current.dateFin },
              dateFin: { gt: current.dateDebut },
            },
            select: { id: true },
          }),
        ]);
        if (conflit || indisponibilite) throw new Error("CONFLIT_TECHNICIEN");
      }

      return tx.rendezVous.update({
        where: { id: current.id },
        data: { mecanicienId },
        include: {
          client: true,
          camion: true,
          travee: true,
          mecanicien: true,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, rdv });
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    if (error instanceof Error && [
      "AFFECTATION_FERMEE",
      "TECHNICIEN_INDISPONIBLE",
      "CONFLIT_TECHNICIEN",
    ].includes(error.message)) {
      return NextResponse.json(
        { error: "Ce technicien n'est pas disponible pour l'intégralité de ce créneau." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Le planning a été modifié simultanément. Actualisez le dossier et réessayez." },
        { status: 409 }
      );
    }
    console.error("Erreur PATCH /api/sav/rdv/affectation:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'affectation du technicien." },
      { status: 500 }
    );
  }
}
