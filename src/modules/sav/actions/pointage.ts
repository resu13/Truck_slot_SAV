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
  canEstimateSavPointages,
  canRegulateSavPointages,
} from "@/modules/sav/services/permissions";
import { pointageActionSchema, pointageConfigSchema } from "@/modules/sav/schemas/pointage";
import { findTechnicianConflicts, occupyingAppointments } from "@/lib/workshop-occupancy";
import { assertReportResourcesAvailable, ReportResourceConflict } from "@/lib/planning-reports";
import { calculerDureeProposee, gammeDepuisModele } from "@/lib/man-authorized-reference";
import { debutHistorique30Jours, deriveParGamme, passageDeriveSelect } from "@/modules/sav/services/historique-derive";
import { numeroORValide } from "@/modules/sav/validators/or";

const activeStatuses: StatutPointageZone[] = ["EN_COURS", "A_VERIFIER"];

class ConflitZonePointage extends Error {
  constructor(readonly conflit: { source: string; id: string; dateDebut: Date; dateFin: Date | null }) {
    super("EMPLACEMENT_OCCUPE");
  }
}

class ConflitEntreePointage extends Error {
  constructor(
    readonly zone: ReportResourceConflict | ConflitZonePointage | null,
    readonly technicien: Awaited<ReturnType<typeof findTechnicianConflicts>> | null,
  ) {
    super("CONFLIT_ENTREE");
  }
}

function dossiersPointables(now: Date): Prisma.RendezVousWhereInput {
  const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const demain = new Date(debutJour);
  demain.setDate(demain.getDate() + 1);
  return {
    OR: [
      { statut: { in: ["ARRIVE", "EN_COURS", "EN_COURS_ATELIER"] } },
      { statut: "CONFIRME", dateDebut: { gte: debutJour, lt: demain } },
    ],
  };
}

const pointableRdvSelect = {
  id: true, camionId: true, statut: true, typeIntervention: true, numeroOR: true,
  tempsPrevuRdvMin: true, heureArriveeAtelier: true, traveeId: true,
  dateDebut: true, dateFin: true, configurationArrivee: true, mecanicienId: true,
} satisfies Prisma.RendezVousSelect;

const pointageInclude = {
  camion: { include: { client: { select: { raisonSociale: true } } } },
  zone: true,
  utilisateurEntree: { select: { id: true, nom: true } },
  rendezVous: {
    select: {
      id: true,
      numeroTicket: true,
      numeroOR: true,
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

    const config = canEditSavPointages(auth.user.role)
      ? await prisma.$transaction(async (tx) => {
          const current = await tx.configurationPointage.findUnique({
            where: { id: 1 }, select: { seuilVerificationHeures: true },
          });
          if (!current) throw new Error("Configuration de pointage introuvable.");
          const cutoff = new Date(Date.now() - current.seuilVerificationHeures * 60 * 60 * 1000);
          await tx.pointageZone.updateMany({
            where: { statut: "EN_COURS", entreeAt: { lt: cutoff } }, data: { statut: "A_VERIFIER" },
          });
          return current;
        })
      : await prisma.configurationPointage.findUnique({
          where: { id: 1 }, select: { seuilVerificationHeures: true },
        });
    if (!config) throw new Error("Configuration de pointage introuvable.");
    const seuil = new Date(Date.now() - config.seuilVerificationHeures * 60 * 60 * 1000);
    const now = new Date();
    const debutHistorique = debutHistorique30Jours(now);
    const recherche = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    const [zones, pointages, rendezVous, camions, affectationsActuelles, reportsActuels, historique] = await Promise.all([
      prisma.zoneAtelier.findMany({
        where: { active: true },
        orderBy: [{ type: "asc" }, { nom: "asc" }],
        include: {
          travee: { select: { estActive: true, accepteAttele: true } },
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
        where: dossiersPointables(now),
        orderBy: { dateDebut: "asc" },
        select: {
          id: true,
          numeroTicket: true,
          numeroOR: true,
          statut: true,
          typeIntervention: true,
          descriptionPanne: true,
          dureeMinutes: true,
          tempsPrevuRdvMin: true,
          dateDebut: true,
          dateFin: true,
          heureRestitutionPrevue: true,
          heureArriveeAtelier: true,
          configurationArrivee: true,
          camion: {
            select: {
              id: true, immatriculation: true, vin: true, marque: true, modele: true, longueurType: true,
              client: { select: { raisonSociale: true } },
            },
          },
        },
      }),
      prisma.camion.findMany({
        ...(recherche ? {
          where: {
            OR: [
              { immatriculation: { contains: recherche, mode: "insensitive" } },
              { vin: { contains: recherche, mode: "insensitive" } },
              { client: { raisonSociale: { contains: recherche, mode: "insensitive" } } },
            ],
          },
        } : {}),
        orderBy: { updatedAt: "desc" },
        take: 80,
        select: {
          id: true, immatriculation: true, vin: true, marque: true, modele: true, longueurType: true,
          client: { select: { raisonSociale: true } },
        },
      }),
      prisma.rendezVous.findMany({
        where: { traveeId: { not: null }, ...occupyingAppointments(now, new Date(now.getTime() + 1)) },
        select: { id: true, traveeId: true },
      }),
      prisma.reportPlanning.findMany({
        where: { statut: "RESERVE", dateDebut: { lte: now }, dateFin: { gt: now } },
        select: { id: true, rendezVousId: true, camionId: true, zoneId: true, traveeId: true },
      }),
      prisma.pointageZone.findMany({
        where: { sortieAt: { gte: debutHistorique, lte: now }, dureeReelleMin: { not: null } },
        select: passageDeriveSelect,
      }),
    ]);
    const pointagesVisibles = pointages.map((pointage) =>
      pointage.statut === "EN_COURS" && pointage.entreeAt < seuil
        ? { ...pointage, statut: StatutPointageZone.A_VERIFIER }
        : pointage
    );

    return NextResponse.json({
      zones: zones.map((zone) => ({
        ...zone,
        pointages: pointagesVisibles.filter((pointage) =>
          pointage.zoneId === zone.id || (zone.traveeId !== null && pointage.zone.traveeId === zone.traveeId)
        ),
        rendezVousActuels: [
          ...affectationsActuelles
            .filter((rdv) => zone.traveeId !== null && rdv.traveeId === zone.traveeId)
            .map((rdv) => rdv.id),
          ...reportsActuels
            .filter((report) => report.zoneId === zone.id || (zone.traveeId !== null && report.traveeId === zone.traveeId))
            .map((report) => report.rendezVousId ?? `camion:${report.camionId}`),
        ],
      })),
      pointages: pointagesVisibles,
      rendezVous,
      camions,
      seuilVerificationHeures: config.seuilVerificationHeures,
      deriveHistorique: deriveParGamme(historique),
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
    const config = await prisma.$transaction((tx) => tx.configurationPointage.upsert({
      where: { id: 1 },
      create: { id: 1, seuilVerificationHeures: parsed.data.seuilVerificationHeures },
      update: { seuilVerificationHeures: parsed.data.seuilVerificationHeures },
      select: { seuilVerificationHeures: true },
    }));
    return NextResponse.json({ success: true, ...config });
  } catch (error) {
    console.error("Erreur PATCH /api/sav/pointage:", error);
    return NextResponse.json({ error: "Impossible de modifier le seuil de vérification." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const contexte: { entree: {
    acteurId: string; rendezVousId: string | null; traveeDemandeeId: string | null;
    traveeActuelleId: string | null; zoneDemandeeId: string; technicienId: string | null;
    debut: Date; fin: Date; technicienDebut: Date; technicienFin: Date; zoneNom: string;
  } | null } = { entree: null };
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
    if (data.action === "CORRIGER" && data.champ === "estimationCouranteMin" && !canEstimateSavPointages(auth.user.role)) {
      return NextResponse.json({ error: "L'estimation est réservée au chef d'atelier." }, { status: 403 });
    }
    if ((data.action === "ENTRER" || data.action === "REVISER") && !canEstimateSavPointages(auth.user.role)) {
      return NextResponse.json({ error: "L'estimation est réservée au chef d'atelier." }, { status: 403 });
    }
    if (data.action !== "CORRIGER" && !canEditSavPointages(auth.user.role)) {
      return NextResponse.json({ error: "Accès au pointage non autorisé." }, { status: 403 });
    }

    const result = await prisma.$transaction(async (tx) => {
      if (data.action === "ENTRER") {
        const zone = await tx.zoneAtelier.findFirst({
          where: { id: data.zoneId, active: true },
          select: { id: true, nom: true, traveeId: true, travee: { select: { estActive: true, accepteAttele: true } } },
        });
        if (!zone) throw new Error("ZONE_INCONNUE");

        let rdv = data.rendezVousId
          ? await tx.rendezVous.findUnique({
              where: { id: data.rendezVousId },
              select: pointableRdvSelect,
            })
          : null;
        if (data.rendezVousId && !rdv) throw new Error("RDV_INCONNU");
        if (!data.rendezVousId && data.camionId) {
          const dossiers = await tx.rendezVous.findMany({
            where: { camionId: data.camionId, ...dossiersPointables(new Date()) },
            select: pointableRdvSelect,
            take: 2,
          });
          if (dossiers.length > 1) throw new Error("PLUSIEURS_DOSSIERS_POINTABLES");
          rdv = dossiers[0] ?? null;
        }
        if (rdv && !["CONFIRME", "ARRIVE", "EN_COURS", "EN_COURS_ATELIER"].includes(rdv.statut)) {
          throw new Error("RDV_NON_POINTABLE");
        }
        if (!rdv) throw new Error("DOSSIER_OR_REQUIS");
        if (!numeroORValide(rdv.numeroOR)) throw new Error("OR_MANQUANT");
        const camionId = rdv?.camionId ?? data.camionId!;
        const camion = await tx.camion.findUnique({ where: { id: camionId }, select: { modele: true, longueurType: true } });
        if (!camion) throw new Error("CAMION_INCONNU");
        const attele = rdv ? rdv.configurationArrivee === "ATTELE" : camion.longueurType === "ATTELE";
        const gamme = gammeDepuisModele(camion.modele);
        if (gamme && data.gammeMan && gamme !== data.gammeMan) throw new Error("GAMME_INCOMPATIBLE");
        if (calculerDureeProposee({
          codesOperations: data.codesOperations ?? [], gamme: gamme ?? data.gammeMan, estAttele: attele,
        }).codesIgnores.length) throw new Error("OPERATION_INCOMPATIBLE");
        if (zone.traveeId && (!zone.travee?.estActive || (attele && !zone.travee.accepteAttele))) {
          throw new Error("TRAVEE_INCOMPATIBLE");
        }
        const alreadyActive = await tx.pointageZone.findFirst({
          where: { camionId, statut: { in: activeStatuses } },
        });
        if (alreadyActive) {
          if (alreadyActive.id !== data.transitionPointageId) throw new Error("CAMION_DEJA_ACTIF");
          if (alreadyActive.rendezVousId && alreadyActive.rendezVousId !== rdv?.id) {
            throw new Error("DOSSIER_POINTAGE_DIFFERENT");
          }
        } else if (data.transitionPointageId) {
          throw new Error("POINTAGE_DEJA_CLOTURE");
        }
        const maintenant = new Date();
        contexte.entree = {
          acteurId: auth.user!.id, rendezVousId: rdv?.id ?? null,
          traveeDemandeeId: zone.traveeId, traveeActuelleId: rdv?.traveeId ?? null,
          zoneDemandeeId: zone.id, technicienId: rdv?.mecanicienId ?? null,
          debut: maintenant, fin: new Date(maintenant.getTime() + 1),
          technicienDebut: maintenant, technicienFin: new Date(maintenant.getTime() + 1), zoneNom: zone.nom,
        };
        const technicien = rdv?.mecanicienId
          ? await findTechnicianConflicts(tx, rdv.mecanicienId, rdv.id, maintenant, contexte.entree.technicienFin)
          : null;
        let conflitZone: ReportResourceConflict | ConflitZonePointage | null = null;
        try {
          await assertReportResourcesAvailable(tx, maintenant, new Date(maintenant.getTime() + 1), {
            zoneId: zone.id, traveeId: zone.traveeId, rendezVousId: rdv?.id, camionId,
          });

          const occupant = await tx.pointageZone.findFirst({
            where: {
              statut: { in: activeStatuses },
              ...(alreadyActive && alreadyActive.zoneId !== zone.id ? { id: { not: alreadyActive.id } } : {}),
              OR: [
                { zoneId: zone.id },
                ...(zone.traveeId ? [{ zone: { traveeId: zone.traveeId } }] : []),
              ],
            },
            select: { id: true, entreeAt: true },
          });
          if (occupant) throw new ConflitZonePointage({ source: "pointage", id: occupant.id, dateDebut: occupant.entreeAt, dateFin: null });
          if (zone.traveeId) {
            const affectation = await tx.rendezVous.findFirst({
              where: {
                traveeId: zone.traveeId,
                ...(rdv ? { id: { not: rdv.id } } : {}),
                ...occupyingAppointments(maintenant, contexte.entree.technicienFin),
              },
              select: { id: true, dateDebut: true, dateFin: true },
            });
            if (affectation) throw new ConflitZonePointage({ source: "rendezVous", ...affectation });
          }
          if (rdv && zone.traveeId && rdv.traveeId !== zone.traveeId && rdv.dateFin > maintenant) {
            const debut = new Date(Math.max(maintenant.getTime(), rdv.dateDebut.getTime()));
            contexte.entree.debut = debut;
            contexte.entree.fin = rdv.dateFin;
            await assertReportResourcesAvailable(tx, debut, rdv.dateFin, {
              traveeId: zone.traveeId, rendezVousId: rdv.id, camionId,
            });
            const affectation = await tx.rendezVous.findFirst({
              where: {
                id: { not: rdv.id },
                traveeId: zone.traveeId,
                ...occupyingAppointments(debut, rdv.dateFin),
              },
              select: { id: true, dateDebut: true, dateFin: true },
            });
            if (affectation) throw new ConflitZonePointage({ source: "rendezVous", ...affectation });
          }
        } catch (error) {
          if (error instanceof ReportResourceConflict || error instanceof ConflitZonePointage) conflitZone = error;
          else throw error;
        }
        if (conflitZone || technicien?.conflits.length) {
          throw new ConflitEntreePointage(conflitZone, technicien);
        }

        if (alreadyActive) {
          if (!data.motifSortie) throw new Error("MOTIF_SORTIE_REQUIS");
          const now = new Date();
          const duree = Math.max(0, Math.round((now.getTime() - alreadyActive.entreeAt.getTime()) / 60_000));
          await tx.pointageZone.update({
            where: { id: alreadyActive.id },
            data: {
              sortieAt: now,
              dureeReelleMin: duree,
              ecartExecutionMin: duree - alreadyActive.estimationCouranteMin,
              statut: "CLOTURE",
              utilisateurSortieId: auth.user.id,
            },
          });
          await tx.auditCorrectionPointage.create({
            data: {
              pointageId: alreadyActive.id, champModifie: "sortieAt", ancienneValeur: null,
              nouvelleValeur: now.toISOString(), motif: data.motifSortie, auteurId: auth.user.id,
            },
          });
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
        const reports = await tx.reportPlanning.findMany({
          where: {
            statut: { not: "ANNULE" }, dateFin: { gt: maintenant },
            OR: [
              ...(rdv ? [{ rendezVousId: rdv.id }] : []),
              { sourceKey: `camion:${camionId}` },
              ...(alreadyActive ? [{ pointageId: alreadyActive.id }] : []),
            ],
          },
        });
        for (const report of reports) {
          const obsoleteSource = Boolean(rdv && report.sourceKey === `camion:${camionId}`);
          const sameZone = report.traveeId
            ? report.traveeId === zone.traveeId
            : report.zoneId === zone.id;
          await tx.reportPlanning.update({
            where: { id: report.id },
            data: obsoleteSource
              ? { statut: "ANNULE" }
              : sameZone || report.statut === "A_PLANIFIER"
                ? { pointageId: created.id }
                : {
                    pointageId: created.id, statut: "A_PLANIFIER",
                    zoneId: null, traveeId: null, mecanicienId: null,
                  },
          });
        }
        if (rdv) {
          await tx.rendezVous.update({
            where: { id: rdv.id },
            data: {
              traveeId: zone.traveeId,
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
        await tx.auditCorrectionPointage.create({
          data: {
            pointageId: session.id, champModifie: "sortieAt", ancienneValeur: null,
            nouvelleValeur: now.toISOString(), motif: data.motif, auteurId: auth.user.id,
          },
        });
        if (data.clotureFinale && session.rendezVousId) {
          await tx.rendezVous.updateMany({
            where: { id: session.rendezVousId, statut: "EN_COURS_ATELIER" },
            data: { statut: "TERMINE_ATELIER" },
          });
        }
        if (data.clotureFinale) {
          await tx.reportPlanning.updateMany({
            where: {
              statut: { not: "ANNULE" }, dateFin: { gt: now },
              ...(session.rendezVousId ? { rendezVousId: session.rendezVousId } : { pointageId: session.id }),
            },
            data: { statut: "ANNULE" },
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
      if (data.champ === "sortieAt") {
        await tx.reportPlanning.updateMany({
          where: {
            statut: { not: "ANNULE" }, dateFin: { gt: new Date() },
            ...(session.rendezVousId ? { rendezVousId: session.rendezVousId } : { pointageId: session.id }),
          },
          data: { statut: "ANNULE" },
        });
      }
      return corrected;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, pointage: result });
  } catch (error) {
    if (error instanceof ConflitEntreePointage) {
      const conflitTravee = Boolean(error.zone);
      const conflitTechnicien = Boolean(error.technicien?.conflits.length);
      console.warn("Conflit d'entrée en zone SAV", {
        ...contexte.entree,
        conflitTravee,
        conflitTechnicien,
        conflit: error.zone instanceof ReportResourceConflict
          ? { source: "report", ...error.zone.report }
          : error.zone?.conflit ?? null,
        conflitsTechnicien: error.technicien?.conflits ?? [],
      });
      const ressources = [
        ...(conflitTravee ? [`la zone ${contexte.entree?.zoneNom ?? contexte.entree?.zoneDemandeeId}`] : []),
        ...(conflitTechnicien ? [`le technicien ${error.technicien?.nom ?? contexte.entree?.technicienId}`] : []),
      ];
      return NextResponse.json({
        error: `Impossible d'entrer : ${ressources.join(" et ")} ${ressources.length > 1 ? "sont indisponibles" : "est indisponible"} (occupation, report ou absence).`,
        conflitTravee, conflitTechnicien,
      }, { status: 409 });
    }
    if (error instanceof Error) {
      const errors: Record<string, [number, string]> = {
        EMPLACEMENT_OCCUPE: [409, "Cet emplacement est déjà affecté à un autre dossier ou véhicule. Choisissez un emplacement libre."],
        TRAVEE_INCOMPATIBLE: [409, "Cet emplacement est inactif ou incompatible avec le véhicule."],
        GAMME_INCOMPATIBLE: [400, "La gamme sélectionnée ne correspond pas au modèle du véhicule."],
        OPERATION_INCOMPATIBLE: [400, "Une opération sélectionnée n'est pas compatible avec la gamme du véhicule."],
        ZONE_INCONNUE: [404, "Zone introuvable ou inactive."],
        RDV_INCONNU: [404, "Rendez-vous introuvable."],
        RDV_NON_POINTABLE: [409, "Ce rendez-vous n'est pas dans un statut autorisant le pointage."],
        DOSSIER_OR_REQUIS: [409, "Créez un dossier d'urgence avec un numéro OR avant l'entrée en zone."],
        OR_MANQUANT: [409, "Renseignez le numéro OR du dossier avant l'entrée en zone."],
        CAMION_INCONNU: [404, "Camion introuvable."],
        PLUSIEURS_DOSSIERS_POINTABLES: [409, "Plusieurs dossiers pointables existent pour ce camion. Actualisez et sélectionnez le dossier concerné."],
        POINTAGE_INCONNU: [404, "Pointage introuvable."],
        CAMION_DEJA_ACTIF: [409, "Ce camion possède déjà un pointage actif. Utilisez l’action de transition."],
        DOSSIER_POINTAGE_DIFFERENT: [409, "Ce camion est déjà pointé sur un autre dossier. Terminez ce pointage avant de changer de dossier."],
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
