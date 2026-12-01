"use server";

import { StatutRDV } from "@prisma/client";
import { z } from "zod";
import { getAvailableSlots } from "@/lib/scheduling-engine";
import { prisma } from "@/lib/prisma";
import { annulerRendezVous, replanifierRendezVous } from "@/lib/scheduling-engine";
import {
  notifierAnnulationRDV,
  notifierConfirmationRDV,
} from "@/lib/notifications/notification-service";
import { getRdvClientDetails } from "@/lib/rdv-client-details";
import type { CreneauClient, RdvDetails } from "./types";

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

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
    if (rdv.statut !== StatutRDV.CONFIRME || Date.now() >= rdv.dateDebut.getTime()) {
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
    await notifierConfirmationRDV(rdv.id);
    const details = await getRdvClientDetails(token);
    if (!details) return { ok: false, error: "Le rendez-vous n'a pas pu être rechargé." };
    return { ok: true, data: details };
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return { ok: false, error: "Dossier introuvable." };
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
      return { ok: false, error: "L'annulation est possible uniquement avant le début d'un rendez-vous confirmé." };
    }
    if (error instanceof Error && "code" in error && error.code === "P2034") {
      return { ok: false, error: "Le rendez-vous vient d'être modifié. Rechargez la page et réessayez." };
    }
    console.error("Erreur d'annulation du rendez-vous:", error);
    return { ok: false, error: "Erreur serveur lors de l'annulation." };
  }
}
