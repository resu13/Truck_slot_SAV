"use server";

import { Prisma, Specialite } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { ACTIVE_POINTAGE_STATUSES, activeOrFutureAppointments, occupyingOrOverlappingAppointments } from "@/lib/workshop-occupancy";
import { canConfigureSavWorkshop } from "@/modules/sav/services/permissions";

export type SettingsActionResult = { ok: true; message: string } | { ok: false; error: string };

const traveeSchema = z.object({
  id: z.string().optional(),
  nom: z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(100),
  accepteAttele: z.boolean(),
  estActive: z.boolean(),
});

const mecanicienSchema = z.object({
  id: z.string().optional(),
  nom: z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(120),
  specialite: z.nativeEnum(Specialite),
  estActif: z.boolean(),
});

function getString(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

function getBoolean(data: FormData, key: string): boolean {
  return data.get(key) === "on";
}

function getId(data: FormData): string | undefined {
  return getString(data, "id").trim() || undefined;
}

function handlePrismaError(error: unknown): SettingsActionResult {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { ok: false, error: "Ce nom est déjà utilisé." };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return { ok: false, error: "Cette ressource n'existe plus. Actualisez la page." };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return { ok: false, error: "Le planning a changé simultanément. Actualisez la page puis réessayez." };
  }
  console.error("Erreur de configuration atelier:", error);
  return { ok: false, error: "Une erreur est survenue. Réessayez." };
}

function revalidateSettings(): void {
  revalidatePath("/atelier/parametres");
  revalidatePath("/atelier");
}

async function requireWorkshopConfiguration(): Promise<SettingsActionResult | null> {
  const user = await getCurrentAtelierUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!canConfigureSavWorkshop(user.role)) {
    return { ok: false, error: "Cette action est réservée au Chef d’atelier et au Directeur SAV." };
  }
  return null;
}

export async function saveTravee(data: FormData): Promise<SettingsActionResult> {
  const authorizationError = await requireWorkshopConfiguration();
  if (authorizationError) return authorizationError;

  const parsed = traveeSchema.safeParse({
    id: getId(data),
    nom: getString(data, "nom"),
    accepteAttele: getBoolean(data, "accepteAttele"),
    estActive: getBoolean(data, "estActive"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };

  try {
    const { id, ...values } = parsed.data;
    await prisma.$transaction(async (tx) => {
      if (id && !values.estActive) {
        const [rdvActif, pointageActif] = await Promise.all([
          tx.rendezVous.findFirst({
            where: { traveeId: id, ...activeOrFutureAppointments(new Date()) },
            select: { id: true },
          }),
          tx.pointageZone.findFirst({
            where: { zone: { traveeId: id }, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
            select: { id: true },
          }),
        ]);
        if (rdvActif || pointageActif) throw new Error("TRAVEE_OCCUPEE");
      }
      if (id && (!values.estActive || !values.accepteAttele)) {
        const report = await tx.reportPlanning.findFirst({
          where: {
            traveeId: id, statut: "RESERVE", dateFin: { gt: new Date() },
            ...(!values.estActive ? {} : {
              OR: [
                { rendezVous: { configurationArrivee: "ATTELE" } },
                { rendezVousId: null, camion: { longueurType: "ATTELE" } },
              ],
            }),
          },
          select: { id: true },
        });
        if (report) throw new Error("TRAVEE_OCCUPEE");
      }

      if (id) await tx.travee.update({ where: { id }, data: values });
      else await tx.travee.create({ data: values });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidateSettings();
    return { ok: true, message: "Travée enregistrée." };
  } catch (error) {
    if (error instanceof Error && error.message === "TRAVEE_OCCUPEE") {
      return { ok: false, error: "Impossible de modifier cette travée : elle est occupée ou réservée." };
    }
    return handlePrismaError(error);
  }
}

export async function saveMecanicien(data: FormData): Promise<SettingsActionResult> {
  const authorizationError = await requireWorkshopConfiguration();
  if (authorizationError) return authorizationError;

  const parsed = mecanicienSchema.safeParse({
    id: getId(data),
    nom: getString(data, "nom"),
    specialite: getString(data, "specialite"),
    estActif: getBoolean(data, "estActif"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };

  try {
    const { id, ...values } = parsed.data;
    await prisma.$transaction(async (tx) => {
      if (id && !values.estActif) {
        const rdvActif = await tx.rendezVous.findFirst({
          where: {
            mecanicienId: id,
            ...activeOrFutureAppointments(new Date()),
          },
          select: { id: true },
        });
        if (rdvActif) throw new Error("MECANICIEN_OCCUPE");
        const report = await tx.reportPlanning.findFirst({
          where: { mecanicienId: id, statut: "RESERVE", dateFin: { gt: new Date() } },
          select: { id: true },
        });
        if (report) throw new Error("MECANICIEN_OCCUPE");
      }

      if (id) await tx.mecanicien.update({ where: { id }, data: values });
      else await tx.mecanicien.create({ data: values });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidateSettings();
    return { ok: true, message: "Ressource technique enregistrée." };
  } catch (error) {
    if (error instanceof Error && error.message === "MECANICIEN_OCCUPE") {
      return { ok: false, error: "Impossible de désactiver cette ressource : elle est occupée ou réservée." };
    }
    return handlePrismaError(error);
  }
}

const absenceSchema = z.object({
  mecanicienId: z.string().min(1, "Sélectionnez un technicien."),
  dateDebut: z.string().datetime({ offset: true }),
  dateFin: z.string().datetime({ offset: true }),
  motif: z.string().trim().min(2, "Précisez le motif de l'absence.").max(200),
}).refine((value) => new Date(value.dateFin) > new Date(value.dateDebut), {
  path: ["dateFin"],
  message: "La fin doit être postérieure au début.",
});

export async function createIndisponibilite(data: FormData): Promise<SettingsActionResult> {
  const authorizationError = await requireWorkshopConfiguration();
  if (authorizationError) return authorizationError;

  const parsed = absenceSchema.safeParse({
    mecanicienId: getString(data, "mecanicienId"),
    dateDebut: getString(data, "dateDebut"),
    dateFin: getString(data, "dateFin"),
    motif: getString(data, "motif"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };

  const dateDebut = new Date(parsed.data.dateDebut);
  const dateFin = new Date(parsed.data.dateFin);
  try {
    await prisma.$transaction(async (tx) => {
      const mecanicien = await tx.mecanicien.findFirst({
        where: { id: parsed.data.mecanicienId, estActif: true },
        select: { id: true },
      });
      if (!mecanicien) throw new Error("MECANICIEN_INACTIF");

      const [rdv, absence, report] = await Promise.all([
        tx.rendezVous.findFirst({
          where: {
            mecanicienId: mecanicien.id,
            ...occupyingOrOverlappingAppointments(dateDebut, dateFin),
          },
          select: { id: true },
        }),
        tx.indisponibiliteMecanicien.findFirst({
          where: {
            mecanicienId: mecanicien.id,
            dateDebut: { lt: dateFin },
            dateFin: { gt: dateDebut },
          },
          select: { id: true },
        }),
        tx.reportPlanning.findFirst({
          where: {
            mecanicienId: mecanicien.id, statut: "RESERVE",
            dateDebut: { lt: dateFin }, dateFin: { gt: dateDebut },
          },
          select: { id: true },
        }),
      ]);
      if (rdv || report) throw new Error("ABSENCE_CONFLIT_RDV");
      if (absence) throw new Error("ABSENCE_CONFLIT_ABSENCE");

      await tx.indisponibiliteMecanicien.create({
        data: { ...parsed.data, dateDebut, dateFin },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    revalidateSettings();
    return { ok: true, message: "Indisponibilité enregistrée." };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "MECANICIEN_INACTIF") {
        return { ok: false, error: "Seuls les techniciens actifs peuvent recevoir une indisponibilité." };
      }
      if (error.message === "ABSENCE_CONFLIT_RDV") {
        return { ok: false, error: "Un rendez-vous est déjà affecté à ce technicien sur cette période." };
      }
      if (error.message === "ABSENCE_CONFLIT_ABSENCE") {
        return { ok: false, error: "Une autre indisponibilité chevauche déjà cette période." };
      }
    }
    return handlePrismaError(error);
  }
}

export async function deleteIndisponibilite(data: FormData): Promise<SettingsActionResult> {
  const authorizationError = await requireWorkshopConfiguration();
  if (authorizationError) return authorizationError;

  const id = getString(data, "id").trim();
  if (!id) return { ok: false, error: "Indisponibilité invalide." };

  try {
    await prisma.indisponibiliteMecanicien.delete({ where: { id } });
    revalidateSettings();
    return { ok: true, message: "Indisponibilité supprimée." };
  } catch (error) {
    return handlePrismaError(error);
  }
}
