import { prisma } from "./prisma";
import {
  DUREES_INTERVENTION,
  ATELIER_HORAIRES,
  DELAI_MIN_RESERVATION_HEURES,
} from "./constants";
import {
  TypeIntervention,
  ConfigurationArrivee,
  StatutRDV,
} from "@prisma/client";

export interface CreneauDisponible {
  dateDebut: Date;
  dateFin: Date;
  traveeId: string;
  traveeNom: string;
  mecanicienId: string;
  mecanicienNom: string;
  dureeMinutes: number;
}

export interface GetAvailableSlotsParams {
  date: Date;
  typeIntervention: TypeIntervention;
  configurationArrivee: ConfigurationArrivee;
}

function getHorairesJour(date: Date): { debut: number; fin: number } | null {
  const jour = date.getDay(); // 0 = Dimanche, 6 = Samedi
  if (jour === 0) return null;
  if (jour === 6) return ATELIER_HORAIRES.samedi;
  return ATELIER_HORAIRES.semaine;
}

function genererCreneauxJournee(
  date: Date,
  dureeMinutes: number
): Array<{ debut: Date; fin: Date }> {
  const horaires = getHorairesJour(date);
  if (!horaires) return [];

  const creneaux: Array<{ debut: Date; fin: Date }> = [];
  const maintenant = new Date();
  const limiteMin = new Date(
    maintenant.getTime() + DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000
  );

  // Créneaux toutes les 30 minutes
  for (let minutes = horaires.debut * 60; minutes + dureeMinutes <= horaires.fin * 60; minutes += 30) {
    const debut = new Date(date);
    const heures = Math.floor(minutes / 60);
    const mins = minutes % 60;
    debut.setHours(heures, mins, 0, 0);

    const fin = new Date(debut.getTime() + dureeMinutes * 60 * 1000);

    if (debut >= limiteMin) {
      creneaux.push({ debut, fin });
    }
  }

  return creneaux;
}

/**
 * Calcule les créneaux réellement disponibles pour une date, un type d'intervention
 * et une configuration d'arrivée (SOLO vs ATTELE).
 * Règle de capacité croisée : une travée compatible ET un mécanicien disponible
 * doivent être libres simultanément sur tout l'intervalle.
 */
export async function getAvailableSlots(
  params: GetAvailableSlotsParams
): Promise<CreneauDisponible[]> {
  const { date, typeIntervention, configurationArrivee } = params;
  const dureeMinutes = DUREES_INTERVENTION[typeIntervention];
  const creneaux = genererCreneauxJournee(date, dureeMinutes);

  if (creneaux.length === 0) return [];

  const travees = await prisma.travee.findMany({
    where: {
      estActive: true,
      ...(configurationArrivee === "ATTELE" ? { accepteAttele: true } : {}),
    },
    orderBy: { nom: "asc" },
  });

  if (travees.length === 0) return [];

  const mecaniciens = await prisma.mecanicien.findMany({
    where: { estDisponible: true },
    orderBy: { nom: "asc" },
  });

  if (mecaniciens.length === 0) return [];

  const debutJournee = new Date(date);
  debutJournee.setHours(0, 0, 0, 0);
  const finJournee = new Date(date);
  finJournee.setHours(23, 59, 59, 999);

  const rdvsExistants = await prisma.rendezVous.findMany({
    where: {
      dateDebut: { lt: finJournee },
      dateFin: { gt: debutJournee },
      statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
    },
  });

  const creneauxDisponibles: CreneauDisponible[] = [];

  for (const creneau of creneaux) {
    const traveeLibre = travees.find((travee) => {
      const conflit = rdvsExistants.some(
        (rdv) =>
          rdv.traveeId === travee.id &&
          rdv.dateDebut < creneau.fin &&
          rdv.dateFin > creneau.debut
      );
      return !conflit;
    });

    if (!traveeLibre) continue;

    // Prioriser le mécanicien dont la spécialité correspond au type d'intervention
    const mecaniciensTries = [...mecaniciens].sort((a, b) => {
      const scoreA =
        (typeIntervention === "DIAGNOSTIC" && a.specialite === "DIAGNOSTIC") ||
        (typeIntervention !== "DIAGNOSTIC" && a.specialite === "MECANIQUE")
          ? 0
          : 1;
      const scoreB =
        (typeIntervention === "DIAGNOSTIC" && b.specialite === "DIAGNOSTIC") ||
        (typeIntervention !== "DIAGNOSTIC" && b.specialite === "MECANIQUE")
          ? 0
          : 1;
      return scoreA - scoreB;
    });

    const mecanicienLibre = mecaniciensTries.find((mec) => {
      const conflit = rdvsExistants.some(
        (rdv) =>
          rdv.mecanicienId === mec.id &&
          rdv.dateDebut < creneau.fin &&
          rdv.dateFin > creneau.debut
      );
      return !conflit;
    });

    if (!mecanicienLibre) continue;

    creneauxDisponibles.push({
      dateDebut: creneau.debut,
      dateFin: creneau.fin,
      traveeId: traveeLibre.id,
      traveeNom: traveeLibre.nom,
      mecanicienId: mecanicienLibre.id,
      mecanicienNom: mecanicienLibre.nom,
      dureeMinutes,
    });
  }

  return creneauxDisponibles;
}

export interface ReserverCreneauParams {
  clientId: string;
  camionId: string;
  traveeId: string;
  mecanicienId: string;
  typeIntervention: TypeIntervention;
  configurationArrivee: ConfigurationArrivee;
  descriptionPanne: string;
  photoUrl?: string | null;
  dateDebut: Date;
  dateFin: Date;
  dureeMinutes: number;
}

/**
 * Réserve un créneau de manière atomique pour empêcher tout doublon simultané.
 */
export async function reserverCreneau(params: ReserverCreneauParams) {
  return await prisma.$transaction(async (tx) => {
    const conflitTravee = await tx.rendezVous.findFirst({
      where: {
        traveeId: params.traveeId,
        statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
        dateDebut: { lt: params.dateFin },
        dateFin: { gt: params.dateDebut },
      },
    });

    if (conflitTravee) {
      throw new Error("CONFLIT_TRAVEE");
    }

    const conflitMecanicien = await tx.rendezVous.findFirst({
      where: {
        mecanicienId: params.mecanicienId,
        statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
        dateDebut: { lt: params.dateFin },
        dateFin: { gt: params.dateDebut },
      },
    });

    if (conflitMecanicien) {
      throw new Error("CONFLIT_MECANICIEN");
    }

    const annee = new Date().getFullYear();
    const count = await tx.rendezVous.count();
    const numeroTicket = `TS-${annee}-${String(count + 1).padStart(4, "0")}`;

    return await tx.rendezVous.create({
      data: {
        numeroTicket,
        clientId: params.clientId,
        camionId: params.camionId,
        traveeId: params.traveeId,
        mecanicienId: params.mecanicienId,
        typeIntervention: params.typeIntervention,
        configurationArrivee: params.configurationArrivee,
        descriptionPanne: params.descriptionPanne,
        photoUrl: params.photoUrl ?? null,
        dateDebut: params.dateDebut,
        dateFin: params.dateFin,
        dureeMinutes: params.dureeMinutes,
        statut: StatutRDV.CONFIRME,
      },
      include: {
        client: true,
        camion: true,
        travee: true,
        mecanicien: true,
      },
    });
  });
}
