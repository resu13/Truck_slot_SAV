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
import { ACTIVE_POINTAGE_STATUSES, findTechnicianConflicts, occupyingAppointments } from "@/lib/workshop-occupancy";
import { annulerReportsSansPointageActif } from "@/lib/planning-reports";
import { numeroORValide } from "@/modules/sav/validators/or";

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

type Conflit = { source: string; id: string; dateDebut: Date; dateFin: Date | null };

class ConflitDemarrage extends Error {
  constructor(
    readonly contexte: {
      acteurId: string;
      rendezVousId: string;
      traveeDemandeeId: string | null;
      traveeActuelleId: string | null;
      technicienId: string | null;
      debut: Date;
      fin: Date;
      conflitsTravee: Conflit[];
      conflitsTechnicien: Conflit[];
    },
    readonly traveeNom: string | null,
    readonly technicienNom: string | null,
  ) {
    super("CONFLIT_DEMARRAGE");
  }
}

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
      const current = await tx.rendezVous.findUnique({
        where: { id: rdvId },
        include: { travee: { select: { nom: true } } },
      });
      if (!current) throw new Error("RDV_INCONNU");
      if (!TRANSITIONS[current.statut].includes(nouveauStatut)) {
        throw new Error("TRANSITION_STATUT_INVALIDE");
      }

      if (nouveauStatut === StatutRDV.EN_COURS) {
        if (!numeroORValide(current.numeroOR)) throw new Error("OR_MANQUANT");
        const now = new Date();
        const fin = new Date(now.getTime() + 1);
        const reportWhere = {
          statut: "RESERVE" as const, dateDebut: { lt: fin }, dateFin: { gt: now },
          OR: [{ rendezVousId: null }, { rendezVousId: { not: current.id } }],
        };
        const [pointage, reportTravee, rdvTravee, technicien] = await Promise.all([
          current.traveeId ? tx.pointageZone.findFirst({
            where: { zone: { traveeId: current.traveeId }, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
            select: { id: true, entreeAt: true },
          }) : null,
          current.traveeId ? tx.reportPlanning.findFirst({
            where: { ...reportWhere, traveeId: current.traveeId },
            select: { id: true, dateDebut: true, dateFin: true },
          }) : null,
          current.traveeId ? tx.rendezVous.findFirst({
            where: { id: { not: current.id }, traveeId: current.traveeId, ...occupyingAppointments(now, fin) },
            select: { id: true, dateDebut: true, dateFin: true },
          }) : null,
          current.mecanicienId ? findTechnicianConflicts(tx, current.mecanicienId, current.id, now, fin) : null,
        ]);
        const conflitsTravee: Conflit[] = [];
        const conflitsTechnicien = technicien?.conflits ?? [];
        if (pointage) conflitsTravee.push({ source: "pointage", id: pointage.id, dateDebut: pointage.entreeAt, dateFin: null });
        if (reportTravee) conflitsTravee.push({ source: "report", ...reportTravee });
        if (rdvTravee) conflitsTravee.push({ source: "rendezVous", ...rdvTravee });
        if (conflitsTravee.length || conflitsTechnicien.length) {
          throw new ConflitDemarrage({
            acteurId: auth.user!.id, rendezVousId: current.id,
            traveeDemandeeId: current.traveeId, traveeActuelleId: current.traveeId,
            technicienId: current.mecanicienId, debut: now, fin,
            conflitsTravee, conflitsTechnicien,
          }, current.travee?.nom ?? null, technicien?.nom ?? null);
        }
      }

      if (["PRET_RETRAIT", "CLOTURE", "ANNULE", "TERMINE_ATELIER"].includes(nouveauStatut)) {
        await annulerReportsSansPointageActif(tx, current.id, new Date());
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
    if (error instanceof ConflitDemarrage) {
      const conflitTravee = error.contexte.conflitsTravee.length > 0;
      const conflitTechnicien = error.contexte.conflitsTechnicien.length > 0;
      console.warn("Conflit de démarrage SAV", { ...error.contexte, conflitTravee, conflitTechnicien });
      const ressources = [
        ...(conflitTravee ? [`l'emplacement ${error.traveeNom ?? error.contexte.traveeDemandeeId}`] : []),
        ...(conflitTechnicien ? [`le technicien ${error.technicienNom ?? error.contexte.technicienId}`] : []),
      ];
      return NextResponse.json({
        error: `Impossible de démarrer : ${ressources.join(" et ")} ${ressources.length > 1 ? "sont indisponibles" : "est indisponible"} à cet instant (occupation, report ou absence).`,
        conflitTravee, conflitTechnicien,
      }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "TRANSITION_STATUT_INVALIDE") {
      return NextResponse.json(
        { error: "Cette transition de statut n'est pas autorisée." },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message === "OR_MANQUANT") {
      return NextResponse.json({ error: "Renseignez le numéro OR avant de démarrer l'intervention." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "EMPLACEMENT_OCCUPE") {
      return NextResponse.json({ error: "Cet emplacement est déjà affecté à un autre dossier ou véhicule." }, { status: 409 });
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
