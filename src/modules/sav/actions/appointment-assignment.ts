import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutRDV } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canManageSavAppointments } from "@/modules/sav/services/permissions";
import { assertReportResourcesAvailable } from "@/lib/planning-reports";
import { ACTIVE_INTERVENTION_STATUSES, ACTIVE_POINTAGE_STATUSES, assertTraveeHasNoActivePointage, occupyingAppointments } from "@/lib/workshop-occupancy";
import { getWorkshopHours } from "@/lib/workshop-hours";

const AffectationSchema = z.union([
  z.object({ rdvId: z.string().min(1), mecanicienId: z.string().min(1).nullable() }).strict(),
  z.object({ rdvId: z.string().min(1), traveeId: z.string().min(1) }).strict(),
]);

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

    const { rdvId } = parsed.data;
    const rdv = await prisma.$transaction(async (tx) => {
      const current = await tx.rendezVous.findUnique({ where: { id: rdvId } });
      if (!current) throw new Error("RDV_INCONNU");
      if ("traveeId" in parsed.data) {
        const { traveeId } = parsed.data;
        if (current.statut !== StatutRDV.ARRIVE) throw new Error("TRAVEE_STATUT_INVALIDE");
        const pointageActif = await tx.pointageZone.findFirst({
          where: { camionId: current.camionId, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
          select: { id: true },
        });
        if (pointageActif) throw new Error("TRAVEE_POINTAGE_ACTIF");
        const travee = await tx.travee.findFirst({
          where: {
            id: traveeId,
            estActive: true,
            ...(current.configurationArrivee === "ATTELE" ? { accepteAttele: true } : {}),
          },
          select: { id: true },
        });
        if (!travee) throw new Error("TRAVEE_INCOMPATIBLE");

        const now = new Date();
        const intervals = [
          { debut: current.dateDebut, fin: current.dateFin },
          { debut: now, fin: new Date(now.getTime() + 1) },
        ];
        try {
          await assertTraveeHasNoActivePointage(tx, traveeId);
          for (const { debut, fin } of intervals) {
            await assertReportResourcesAvailable(tx, debut, fin, { traveeId, rendezVousId: current.id });
            const conflit = await tx.rendezVous.findFirst({
              where: { id: { not: current.id }, traveeId, ...occupyingAppointments(debut, fin) },
              select: { id: true },
            });
            if (conflit) throw new Error("TRAVEE_OCCUPEE");
          }
        } catch (error) {
          if (error instanceof Error && error.message === "EMPLACEMENT_OCCUPE") throw new Error("TRAVEE_OCCUPEE");
          throw error;
        }
        return tx.rendezVous.update({
          where: { id: current.id },
          data: { traveeId },
          include: { client: true, camion: true, travee: true, mecanicien: true },
        });
      }

      const { mecanicienId } = parsed.data;
      if (
        current.statut === StatutRDV.PRET_RETRAIT ||
        current.statut === StatutRDV.CLOTURE ||
        current.statut === StatutRDV.ANNULE
      ) {
        throw new Error("AFFECTATION_FERMEE");
      }

      if (mecanicienId) {
        const pointageActif = await tx.pointageZone.findFirst({
          where: { rendezVousId: current.id, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
          select: { id: true },
        });
        const active = ACTIVE_INTERVENTION_STATUSES.includes(current.statut) || Boolean(pointageActif);
        const now = new Date();
        const fermeture = new Date(now);
        const hours = getWorkshopHours(now);
        if (hours) fermeture.setHours(hours.fin, 0, 0, 0);
        const debut = active ? now : current.dateDebut;
        const fin = active ? new Date(Math.max(now.getTime() + 1, fermeture.getTime())) : current.dateFin;
        const mecanicien = await tx.mecanicien.findFirst({
          where: { id: mecanicienId, estActif: true, estDisponible: true },
          select: { id: true },
        });
        if (!mecanicien) throw new Error("TECHNICIEN_INDISPONIBLE");

        await assertReportResourcesAvailable(tx, debut, fin, {
          mecanicienId, rendezVousId: current.id,
        });
        const [conflit, indisponibilite] = await Promise.all([
          tx.rendezVous.findFirst({
            where: {
              id: { not: current.id },
              mecanicienId,
              ...occupyingAppointments(debut, fin),
            },
            select: { id: true },
          }),
          tx.indisponibiliteMecanicien.findFirst({
            where: {
              mecanicienId,
              dateDebut: { lt: fin },
              dateFin: { gt: debut },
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
    if (error instanceof Error && error.message === "TRAVEE_STATUT_INVALIDE") {
      return NextResponse.json({ error: "L'emplacement ne peut être modifié ici que pour un dossier arrivé." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "TRAVEE_POINTAGE_ACTIF") {
      return NextResponse.json({ error: "Un pointage est actif pour ce camion. Utilisez le pointage pour changer de zone." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "TRAVEE_INCOMPATIBLE") {
      return NextResponse.json({ error: "Cet emplacement est inactif ou incompatible avec le véhicule." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "TRAVEE_OCCUPEE") {
      return NextResponse.json({ error: "Cet emplacement est occupé ou réservé. Choisissez un autre emplacement." }, { status: 409 });
    }
    if (error instanceof Error && [
      "AFFECTATION_FERMEE",
      "TECHNICIEN_INDISPONIBLE",
      "CONFLIT_TECHNICIEN",
      "EMPLACEMENT_OCCUPE",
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
      { error: "Erreur serveur lors de l'affectation." },
      { status: 500 }
    );
  }
}
