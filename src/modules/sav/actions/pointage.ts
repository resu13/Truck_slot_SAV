import { connection, NextRequest, NextResponse } from "next/server";
import {
  Prisma,
  StatutPointageZone,
  StatutRDV,
  TypeIntervention,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  canAccessSavSection,
  canConfigureSavWorkshop,
  canEditSavPointages,
  canRegulateSavPointages,
} from "@/modules/sav/services/permissions";
import { pointageActionSchema, pointageConfigSchema } from "@/modules/sav/schemas/pointage";

const activeStatuses: StatutPointageZone[] = ["EN_COURS", "A_VERIFIER"];

const pointageInclude = {
  camion: { include: { client: { select: { raisonSociale: true } } } },
  zone: true,
  utilisateurEntree: { select: { id: true, nom: true } },
  rendezVous: {
    select: {
      id: true,
      numeroTicket: true,
      tempsPrevuRdvMin: true,
      heureRestitutionPrevue: true,
      dateFin: true,
      statut: true,
    },
  },
} satisfies Prisma.PointageZoneInclude;

export async function GET(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canAccessSavSection(auth.user.role, "pointage")) {
      return NextResponse.json({ error: "Accès au pointage non autorisé." }, { status: 403 });
    }

    const config = await prisma.configurationPointage.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
      select: { seuilVerificationHeures: true },
    });
    const seuil = new Date(Date.now() - config.seuilVerificationHeures * 60 * 60 * 1000);
    await prisma.pointageZone.updateMany({
      where: { statut: "EN_COURS", entreeAt: { lt: seuil } },
      data: { statut: "A_VERIFIER" },
    });

    const now = new Date();
    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const demain = new Date(debutJour);
    demain.setDate(demain.getDate() + 1);
    const [zones, pointages, rendezVous, camions] = await Promise.all([
      prisma.zoneAtelier.findMany({
        where: { active: true },
        orderBy: [{ type: "asc" }, { nom: "asc" }],
        include: {
          pointages: {
            where: { statut: { in: activeStatuses } },
            include: pointageInclude,
            take: 1,
          },
        },
      }),
      prisma.pointageZone.findMany({
        where: { statut: { in: activeStatuses } },
        orderBy: { entreeAt: "asc" },
        include: pointageInclude,
      }),
      prisma.rendezVous.findMany({
        where: {
          OR: [
            { statut: { in: ["ARRIVE", "EN_COURS", "EN_COURS_ATELIER"] } },
            { statut: "CONFIRME", dateDebut: { gte: debutJour, lt: demain } },
          ],
        },
        orderBy: { dateDebut: "asc" },
        select: {
          id: true,
          numeroTicket: true,
          statut: true,
          typeIntervention: true,
          descriptionPanne: true,
          dureeMinutes: true,
          tempsPrevuRdvMin: true,
          dateDebut: true,
          dateFin: true,
          heureRestitutionPrevue: true,
          heureArriveeAtelier: true,
          camion: {
            select: {
              id: true, immatriculation: true, vin: true, marque: true, modele: true,
              client: { select: { raisonSociale: true } },
            },
          },
        },
      }),
      prisma.camion.findMany({
        orderBy: { updatedAt: "desc" },
        take: 80,
        select: {
          id: true, immatriculation: true, vin: true, marque: true, modele: true,
          client: { select: { raisonSociale: true } },
        },
      }),
    ]);

    return NextResponse.json({
      zones,
      pointages,
      rendezVous,
      camions,
      seuilVerificationHeures: config.seuilVerificationHeures,
    });
  } catch (error) {
    console.error("Erreur GET /api/sav/pointage:", error);
    return NextResponse.json({ error: "Impossible de charger le pointage atelier." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canConfigureSavWorkshop(auth.user.role)) {
      return NextResponse.json({ error: "Seul un responsable peut modifier le seuil." }, { status: 403 });
    }
    const parsed = pointageConfigSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Le seuil doit être compris entre 1 et 72 heures." }, { status: 400 });
    }
    const config = await prisma.configurationPointage.upsert({
      where: { id: 1 },
      create: { id: 1, seuilVerificationHeures: parsed.data.seuilVerificationHeures },
      update: { seuilVerificationHeures: parsed.data.seuilVerificationHeures },
      select: { seuilVerificationHeures: true },
    });
    return NextResponse.json({ success: true, ...config });
  } catch (error) {
    console.error("Erreur PATCH /api/sav/pointage:", error);
    return NextResponse.json({ error: "Impossible de modifier le seuil de vérification." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    const parsed = pointageActionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Données de pointage invalides.", details: parsed.error.flatten() }, { status: 400 });
    }
    const data = parsed.data;
    if (data.action === "ENTRER" && !data.rendezVousId && !data.camionId) {
      return NextResponse.json({ error: "Un rendez-vous ou un camion est requis." }, { status: 400 });
    }
    const manager = canRegulateSavPointages(auth.user.role);
    if (data.action === "CORRIGER" && !manager) {
      return NextResponse.json({ error: "Seul un responsable peut corriger un pointage." }, { status: 403 });
    }
    if (data.action !== "CORRIGER" && !canEditSavPointages(auth.user.role)) {
      return NextResponse.json({ error: "Accès au pointage non autorisé." }, { status: 403 });
    }

    const result = await prisma.$transaction(async (tx) => {
      if (data.action === "ENTRER") {
        const zone = await tx.zoneAtelier.findFirst({
          where: { id: data.zoneId, active: true },
          select: { id: true },
        });
        if (!zone) throw new Error("ZONE_INCONNUE");

        const rdv = data.rendezVousId
          ? await tx.rendezVous.findUnique({
              where: { id: data.rendezVousId },
              select: {
                id: true, camionId: true, statut: true, typeIntervention: true,
                tempsPrevuRdvMin: true, heureArriveeAtelier: true,
              },
            })
          : null;
        if (data.rendezVousId && !rdv) throw new Error("RDV_INCONNU");
        if (rdv && !["CONFIRME", "ARRIVE", "EN_COURS", "EN_COURS_ATELIER"].includes(rdv.statut)) {
          throw new Error("RDV_NON_POINTABLE");
        }
        const camionId = rdv?.camionId ?? data.camionId!;
        if (!rdv) {
          const camion = await tx.camion.findUnique({ where: { id: camionId }, select: { id: true } });
          if (!camion) throw new Error("CAMION_INCONNU");
        }

        const alreadyActive = await tx.pointageZone.findFirst({
          where: { camionId, statut: { in: activeStatuses } },
          select: { id: true },
        });
        if (alreadyActive) {
          if (alreadyActive.id !== data.transitionPointageId) throw new Error("CAMION_DEJA_ACTIF");
          const oldSession = await tx.pointageZone.findUnique({ where: { id: alreadyActive.id } });
          if (!oldSession) throw new Error("POINTAGE_INCONNU");
          const now = new Date();
          const duree = Math.max(0, Math.round((now.getTime() - oldSession.entreeAt.getTime()) / 60_000));
          await tx.pointageZone.update({
            where: { id: oldSession.id },
            data: {
              sortieAt: now,
              dureeReelleMin: duree,
              ecartExecutionMin: duree - oldSession.estimationCouranteMin,
              statut: "CLOTURE",
              utilisateurSortieId: auth.user.id,
            },
          });
        } else if (data.transitionPointageId) {
          throw new Error("POINTAGE_DEJA_CLOTURE");
        }

        const occupant = await tx.pointageZone.findFirst({
          where: { zoneId: data.zoneId, statut: { in: activeStatuses }, camionId: { not: camionId } },
          include: { camion: { select: { immatriculation: true } } },
        });
        if (occupant && !data.confirmerOccupation) {
          throw new Error(`ZONE_OCCUPEE:${occupant.camion.immatriculation}`);
        }

        const created = await tx.pointageZone.create({
          data: {
            rendezVousId: rdv?.id ?? null,
            camionId,
            zoneId: data.zoneId,
            utilisateurEntreeId: auth.user.id,
            typeIntervention: rdv?.typeIntervention ?? data.typeIntervention ?? TypeIntervention.URGENCE,
            tempsPrevuRdvMin: rdv?.tempsPrevuRdvMin ?? null,
            estimationInitialeMin: data.estimationMin,
            estimationCouranteMin: data.estimationMin,
            ecartPlanificationMin: rdv ? data.estimationMin - rdv.tempsPrevuRdvMin : null,
          },
          include: pointageInclude,
        });
        if (rdv && ["CONFIRME", "ARRIVE", "EN_COURS"].includes(rdv.statut)) {
          await tx.rendezVous.update({
            where: { id: rdv.id },
            data: {
              statut: StatutRDV.EN_COURS_ATELIER,
              heureArriveeAtelier: rdv.heureArriveeAtelier ?? new Date(),
            },
          });
        }
        return created;
      }

      const session = await tx.pointageZone.findUnique({ where: { id: data.pointageId } });
      if (!session) throw new Error("POINTAGE_INCONNU");
      if (data.action === "REVISER") {
        if (!activeStatuses.includes(session.statut)) throw new Error("POINTAGE_NON_ACTIF");
        await tx.historiqueRevisionEstimation.create({
          data: {
            pointageId: session.id,
            ancienneEstimationMin: session.estimationCouranteMin,
            nouvelleEstimationMin: data.estimationMin,
            motif: data.motif,
            auteurId: auth.user.id,
          },
        });
        return tx.pointageZone.update({
          where: { id: session.id },
          data: {
            estimationCouranteMin: data.estimationMin,
            ecartPlanificationMin: session.tempsPrevuRdvMin === null ? null : data.estimationMin - session.tempsPrevuRdvMin,
          },
          include: pointageInclude,
        });
      }

      if (data.action === "SORTIR") {
        if (!activeStatuses.includes(session.statut)) throw new Error("POINTAGE_NON_ACTIF");
        const now = new Date();
        const duree = Math.max(0, Math.round((now.getTime() - session.entreeAt.getTime()) / 60_000));
        const updated = await tx.pointageZone.update({
          where: { id: session.id },
          data: {
            sortieAt: now,
            dureeReelleMin: duree,
            ecartExecutionMin: duree - session.estimationCouranteMin,
            statut: "CLOTURE",
            utilisateurSortieId: auth.user.id,
          },
          include: pointageInclude,
        });
        if (data.clotureFinale && session.rendezVousId) {
          await tx.rendezVous.updateMany({
            where: { id: session.rendezVousId, statut: "EN_COURS_ATELIER" },
            data: { statut: "TERMINE_ATELIER" },
          });
        }
        return updated;
      }

      if (!manager) throw new Error("CORRECTION_INTERDITE");
      let nextValue: Date | number;
      if (data.champ === "estimationCouranteMin") {
        const parsedNumber = Number(data.nouvelleValeur);
        if (!Number.isInteger(parsedNumber) || parsedNumber < 1 || parsedNumber > 1440) {
          throw new Error("VALEUR_CORRECTION_INVALIDE");
        }
        nextValue = parsedNumber;
      } else {
        nextValue = new Date(data.nouvelleValeur);
        if (Number.isNaN(nextValue.getTime())) throw new Error("VALEUR_CORRECTION_INVALIDE");
      }
      const oldValue = session[data.champ];
      if (data.champ === "entreeAt" && session.sortieAt && nextValue >= session.sortieAt) {
        throw new Error("INTERVALLE_CORRECTION_INVALIDE");
      }
      if (data.champ === "sortieAt" && nextValue <= session.entreeAt) {
        throw new Error("INTERVALLE_CORRECTION_INVALIDE");
      }
      const updateData: Prisma.PointageZoneUpdateInput = {
        [data.champ]: nextValue,
        statut: session.sortieAt || data.champ === "sortieAt" ? "CORRIGE" : session.statut,
      };
      if (data.champ === "estimationCouranteMin") {
        updateData.ecartPlanificationMin = session.tempsPrevuRdvMin === null ? null : (nextValue as number) - session.tempsPrevuRdvMin;
      }
      if (data.champ === "entreeAt" && session.sortieAt) {
        const duration = Math.max(0, Math.round((session.sortieAt.getTime() - (nextValue as Date).getTime()) / 60_000));
        updateData.dureeReelleMin = duration;
        updateData.ecartExecutionMin = duration - session.estimationCouranteMin;
      } else if (data.champ === "sortieAt") {
        const duration = Math.max(0, Math.round(((nextValue as Date).getTime() - session.entreeAt.getTime()) / 60_000));
        updateData.dureeReelleMin = duration;
        updateData.ecartExecutionMin = duration - session.estimationCouranteMin;
        updateData.utilisateurSortie = { connect: { id: auth.user.id } };
      } else if (data.champ === "estimationCouranteMin" && session.dureeReelleMin !== null) {
        updateData.ecartExecutionMin = session.dureeReelleMin - (nextValue as number);
      }
      await tx.auditCorrectionPointage.create({
        data: {
          pointageId: session.id,
          champModifie: data.champ,
          ancienneValeur: oldValue instanceof Date ? oldValue.toISOString() : oldValue === null ? null : String(oldValue),
          nouvelleValeur: nextValue instanceof Date ? nextValue.toISOString() : String(nextValue),
          motif: data.motif,
          auteurId: auth.user.id,
        },
      });
      const corrected = await tx.pointageZone.update({
        where: { id: session.id },
        data: updateData,
        include: pointageInclude,
      });
      if (data.champ === "sortieAt" && session.rendezVousId) {
        await tx.rendezVous.updateMany({
          where: { id: session.rendezVousId, statut: "EN_COURS_ATELIER" },
          data: { statut: "TERMINE_ATELIER" },
        });
      }
      return corrected;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, pointage: result });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith("ZONE_OCCUPEE:")) {
        return NextResponse.json({
          error: "Cette zone est déjà occupée.",
          occupation: error.message.slice("ZONE_OCCUPEE:".length),
        }, { status: 409 });
      }
      const errors: Record<string, [number, string]> = {
        ZONE_INCONNUE: [404, "Zone introuvable ou inactive."],
        RDV_INCONNU: [404, "Rendez-vous introuvable."],
        RDV_NON_POINTABLE: [409, "Ce rendez-vous n'est pas dans un statut autorisant le pointage."],
        CAMION_INCONNU: [404, "Camion introuvable."],
        POINTAGE_INCONNU: [404, "Pointage introuvable."],
        CAMION_DEJA_ACTIF: [409, "Ce camion possède déjà un pointage actif. Utilisez l’action de transition."],
        POINTAGE_DEJA_CLOTURE: [409, "Le pointage à déplacer n'est plus actif."],
        POINTAGE_NON_ACTIF: [409, "Ce pointage n'est plus actif."],
        CORRECTION_INTERDITE: [403, "Correction réservée aux responsables."],
        VALEUR_CORRECTION_INVALIDE: [400, "La valeur de correction est invalide."],
        INTERVALLE_CORRECTION_INVALIDE: [400, "L'heure de sortie doit être postérieure à l'heure d'entrée."],
      };
      const known = errors[error.message];
      if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Le pointage a été modifié simultanément. Actualisez puis réessayez." }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Un camion ou une zone vient d'être affecté. Actualisez l'écran." }, { status: 409 });
    }
    console.error("Erreur POST /api/sav/pointage:", error);
    return NextResponse.json({ error: "Erreur lors de l'enregistrement du pointage." }, { status: 500 });
  }
}
