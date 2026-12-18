"use server";

import { StatutRDV } from "@prisma/client";
import { z } from "zod";
import { getAvailableSlots } from "@/lib/scheduling-engine";
import { prisma } from "@/lib/prisma";
import { DELAI_MIN_RESERVATION_HEURES } from "@/lib/constants";
import {
  enregistrerEnqueteSatisfaction,
  satisfactionAnswersSchema,
} from "@/lib/satisfaction";
import { annulerRendezVous, replanifierRendezVous } from "@/lib/scheduling-engine";
import {
  notifierAnnulationRDV,
  notifierModificationRDV,
} from "@/lib/notifications/notification-service";
import { getRdvClientDetails } from "@/lib/rdv-client-details";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import type { CreneauClient, RdvDetails, SatisfactionDetails } from "./types";

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };
export type EnqueteActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "success"; message: string; survey: SatisfactionDetails };

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const creneauSchema = z.object({
  dateDebut: z.string().datetime(),
  dateFin: z.string().datetime(),
  dureeMinutes: z.number().int().positive(),
  traveeId: z.string().min(1),
  traveeNom: z.string(),
  mecanicienId: z.string().min(1),
  mecanicienNom: z.string(),
});

const tokenSchema = z.string().min(1).max(128);

function formString(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

export async function soumettreEnqueteAction(
  _previousState: EnqueteActionState,
  formData: FormData
): Promise<EnqueteActionState> {
  if (await getCurrentAtelierUser()) {
    return { status: "error", message: "Cette enquête est réservée au client." };
  }

  const parsedToken = tokenSchema.safeParse(formString(formData, "token"));
  const parsedAnswers = satisfactionAnswersSchema.safeParse({
    noteGlobale: Number(formString(formData, "noteGlobale")),
    noteAccueil: Number(formString(formData, "noteAccueil")),
    noteDelai: Number(formString(formData, "noteDelai")),
    noteQualiteIntervention: Number(formString(formData, "noteQualiteIntervention")),
    recommandeAtelier: formString(formData, "recommandeAtelier") === "true"
      ? true
      : formString(formData, "recommandeAtelier") === "false"
        ? false
        : undefined,
    commentaire: formString(formData, "commentaire")?.trim() || null,
  });

  if (!parsedToken.success || !parsedAnswers.success) {
    return { status: "error", message: "Vérifiez les notes et les réponses du formulaire." };
  }

  try {
    const result = await enregistrerEnqueteSatisfaction(parsedToken.data, parsedAnswers.data);
    if (result.status === "not_found") {
      return { status: "error", message: "Dossier introuvable." };
    }
    if (result.status === "not_eligible") {
      return { status: "error", message: "L'enquête sera disponible lorsque le véhicule sera prêt pour retrait." };
    }
    const survey = result.survey;
    return {
      status: "success",
      message: result.status === "saved"
        ? "Merci pour votre retour. Votre avis a bien été enregistré."
        : "Une réponse a déjà été enregistrée pour ce dossier.",
      survey: { ...survey, soumisLe: survey.soumisLe.toISOString() },
    };
  } catch (error) {
    console.error("Erreur lors de l'enregistrement de l'enquête de satisfaction:", error);
    return { status: "error", message: "Impossible d'enregistrer votre avis pour le moment." };
  }
}

export async function chargerCreneauxRdv(
  token: string,
  dateValue: string
): Promise<ActionResult<CreneauClient[]>> {
  const parsedDate = dateSchema.safeParse(dateValue);
  if (!parsedDate.success) return { ok: false, error: "Date invalide." };

  try {
    const rdv = await prisma.rendezVous.findUnique({
      where: { tokenAnnulation: token },
      select: {
        id: true,
        dateDebut: true,
        statut: true,
        typeIntervention: true,
        configurationArrivee: true,
      },
    });
    if (!rdv) return { ok: false, error: "Dossier introuvable." };
    if (
      rdv.statut !== StatutRDV.CONFIRME ||
      rdv.dateDebut.getTime() < Date.now() + DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000
    ) {
      return { ok: false, error: "Ce rendez-vous ne peut plus être modifié." };
    }

    const date = new Date(`${parsedDate.data}T00:00:00`);
    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== Number(parsedDate.data.slice(0, 4)) ||
      date.getMonth() + 1 !== Number(parsedDate.data.slice(5, 7)) ||
      date.getDate() !== Number(parsedDate.data.slice(8, 10))
    ) {
      return { ok: false, error: "Date invalide." };
    }

    const creneaux = await getAvailableSlots({
      date,
      typeIntervention: rdv.typeIntervention,
      configurationArrivee: rdv.configurationArrivee,
      excludeRendezVousId: rdv.id,
    });
    return {
      ok: true,
      data: creneaux.map((creneau) => ({
        ...creneau,
        dateDebut: creneau.dateDebut.toISOString(),
        dateFin: creneau.dateFin.toISOString(),
      })),
    };
  } catch (error) {
    console.error("Erreur de chargement des créneaux de gestion:", error);
    return { ok: false, error: "Impossible de charger les créneaux disponibles." };
  }
}

export async function replanifierRdvClient(
  token: string,
  creneau: CreneauClient
): Promise<ActionResult<RdvDetails>> {
  const parsed = creneauSchema.safeParse(creneau);
  if (!parsed.success) return { ok: false, error: "Créneau invalide." };

  try {
    const rdv = await replanifierRendezVous(token, {
      dateDebut: new Date(parsed.data.dateDebut),
      dateFin: new Date(parsed.data.dateFin),
      traveeId: parsed.data.traveeId,
      mecanicienId: parsed.data.mecanicienId,
      dureeMinutes: parsed.data.dureeMinutes,
    });
    await notifierModificationRDV(rdv.id);
    const details = await getRdvClientDetails(token);
    if (!details) return { ok: false, error: "Le rendez-vous n'a pas pu être rechargé." };
    return { ok: true, data: details };
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return { ok: false, error: "Dossier introuvable." };
    }
    if (error instanceof Error && error.message === "EMPLACEMENT_OCCUPE") {
      return { ok: false, error: "Cet emplacement est déjà occupé. Choisissez une autre disponibilité." };
    }
    if (error instanceof Error && [
      "MODIFICATION_NON_AUTORISEE",
      "RESSOURCE_INDISPONIBLE",
      "CRENEAU_INVALIDE",
      "CONFLIT_REPLANIFICATION",
    ].includes(error.message)) {
      return { ok: false, error: "Le créneau n'est plus disponible ou le rendez-vous ne peut plus être modifié." };
    }
    if (error instanceof Error && "code" in error && error.code === "P2034") {
      return { ok: false, error: "Le planning a changé simultanément. Rechargez la page et réessayez." };
    }
    console.error("Erreur de replanification du rendez-vous:", error);
    return { ok: false, error: "Erreur serveur lors de la modification du rendez-vous." };
  }
}

export async function annulerRdvClient(token: string): Promise<ActionResult<RdvDetails>> {
  try {
    const rdv = await annulerRendezVous(token);
    await notifierAnnulationRDV(rdv.id);
    const details = await getRdvClientDetails(token);
    if (!details) return { ok: false, error: "Le rendez-vous n'a pas pu être rechargé." };
    return { ok: true, data: details };
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return { ok: false, error: "Dossier introuvable." };
    }
    if (error instanceof Error && error.message === "MODIFICATION_NON_AUTORISEE") {
      return {
        ok: false,
        error: `L’annulation est possible uniquement pour un rendez-vous confirmé, au moins ${DELAI_MIN_RESERVATION_HEURES} heures avant son début.`,
      };
    }
    if (error instanceof Error && "code" in error && error.code === "P2034") {
      return { ok: false, error: "Le rendez-vous vient d'être modifié. Rechargez la page et réessayez." };
    }
    console.error("Erreur d'annulation du rendez-vous:", error);
    return { ok: false, error: "Erreur serveur lors de l'annulation." };
  }
}
