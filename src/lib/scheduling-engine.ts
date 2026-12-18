import { prisma } from "./prisma";
import {
  DUREES_INTERVENTION,
  DELAI_MIN_RESERVATION_HEURES,
} from "./constants";
import { getWorkshopHours } from "./workshop-hours";
import { assertReportResourcesAvailable } from "./planning-reports";
import {
  Prisma,
  TypeIntervention,
  ConfigurationArrivee,
  StatutRDV,
} from "@prisma/client";
import {
  ACTIVE_INTERVENTION_STATUSES,
  ACTIVE_POINTAGE_STATUSES,
  assertTraveeHasNoActivePointage,
  occupyingAppointments,
  occupyingOrOverlappingAppointments,
  PLANNED_APPOINTMENT_STATUSES,
} from "./workshop-occupancy";

export interface CreneauDisponible {
  dateDebut: Date;
  dateFin: Date;
  traveeId: string;
  traveeNom: string;
  traveeType: "FOSSE" | "SOL";
  mecanicienId: string;
  mecanicienNom: string;
  dureeMinutes: number;
}

export interface GetAvailableSlotsParams {
  date: Date;
  typeIntervention: TypeIntervention;
  configurationArrivee: ConfigurationArrivee;
  excludeRendezVousId?: string;
}

function genererCreneauxJournee(
  date: Date,
  dureeMinutes: number
): Array<{ debut: Date; fin: Date }> {
  const horaires = getWorkshopHours(date);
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
 * Règle de capacité croisée : un emplacement compatible ET un mécanicien disponible
 * doivent être libres simultanément sur tout l'intervalle.
 */
export async function getAvailableSlots(
  params: GetAvailableSlotsParams
): Promise<CreneauDisponible[]> {
  const { date, typeIntervention, configurationArrivee, excludeRendezVousId } = params;
  const dureeMinutes = DUREES_INTERVENTION[typeIntervention];
  const creneaux = genererCreneauxJournee(date, dureeMinutes);

  if (creneaux.length === 0) return [];

  const travees = await prisma.travee.findMany({
    where: {
      estActive: true,
      ...(configurationArrivee === "ATTELE" ? { accepteAttele: true } : {}),
    },
    orderBy: { nom: "asc" },
    include: { zones: { select: { type: true } } },
  });

  if (travees.length === 0) return [];

  const mecaniciens = await prisma.mecanicien.findMany({
    where: { estActif: true, estDisponible: true },
    orderBy: { nom: "asc" },
  });

  if (mecaniciens.length === 0) return [];

  const debutJournee = new Date(date);
  debutJournee.setHours(0, 0, 0, 0);
  const finJournee = new Date(date);
  finJournee.setHours(23, 59, 59, 999);

  const [rdvsExistants, indisponibilites, pointagesActifs, reports] = await Promise.all([
    prisma.rendezVous.findMany({
      where: {
        ...(excludeRendezVousId ? { id: { not: excludeRendezVousId } } : {}),
        OR: [
          { dateDebut: { lt: finJournee }, dateFin: { gt: debutJournee }, statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] } },
          { statut: { in: ACTIVE_INTERVENTION_STATUSES } },
          { pointagesZone: { some: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } } } },
        ],
      },
      include: { pointagesZone: { where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } }, select: { id: true }, take: 1 } },
    }),
    prisma.indisponibiliteMecanicien.findMany({
      where: {
        dateDebut: { lt: finJournee },
        dateFin: { gt: debutJournee },
      },
      select: { mecanicienId: true, dateDebut: true, dateFin: true },
    }),
    prisma.pointageZone.findMany({
      where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] }, zone: { traveeId: { not: null } } },
      select: { zone: { select: { traveeId: true } } },
    }),
    prisma.reportPlanning.findMany({
      where: {
        statut: "RESERVE", dateDebut: { lt: finJournee }, dateFin: { gt: debutJournee },
        ...(excludeRendezVousId ? { OR: [{ rendezVousId: null }, { rendezVousId: { not: excludeRendezVousId } }] } : {}),
      },
      select: { traveeId: true, mecanicienId: true, dateDebut: true, dateFin: true },
    }),
  ]);

  const creneauxDisponibles: CreneauDisponible[] = [];
  const traveesOccupees = new Set(pointagesActifs.map((pointage) => pointage.zone.traveeId));

  for (const creneau of creneaux) {
    const traveeLibre = travees.find((travee) => {
      if (traveesOccupees.has(travee.id)) return false;
      if (reports.some((report) => report.traveeId === travee.id && report.dateDebut < creneau.fin && report.dateFin > creneau.debut)) return false;
      const conflit = rdvsExistants.some(
        (rdv) =>
          rdv.traveeId === travee.id &&
          (ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) ||
            rdv.pointagesZone.length > 0 ||
            (PLANNED_APPOINTMENT_STATUSES.includes(rdv.statut) &&
              rdv.dateDebut < creneau.fin &&
              rdv.dateFin > creneau.debut))
      );
      return !conflit;
    });

    if (!traveeLibre) continue;

    // Prioriser le mécanicien dont la spécialité correspond au type d'intervention
    const mecaniciensTries = [...mecaniciens].sort((a, b) => {
      const scoreA =
        (typeIntervention === "DIAGNOSTIC" && a.specialite === "DIAGNOSTIC_MAN_CATS") ||
        (typeIntervention !== "DIAGNOSTIC" && a.specialite === "MECANIQUE_LOURDE") ||
        a.specialite === "POLYVALENT"
          ? 0
          : 1;
      const scoreB =
        (typeIntervention === "DIAGNOSTIC" && b.specialite === "DIAGNOSTIC_MAN_CATS") ||
        (typeIntervention !== "DIAGNOSTIC" && b.specialite === "MECANIQUE_LOURDE") ||
        b.specialite === "POLYVALENT"
          ? 0
          : 1;
      return scoreA - scoreB;
    });

    const mecanicienLibre = mecaniciensTries.find((mec) => {
      if (reports.some((report) => report.mecanicienId === mec.id && report.dateDebut < creneau.fin && report.dateFin > creneau.debut)) return false;
      const conflit = rdvsExistants.some(
        (rdv) =>
          rdv.mecanicienId === mec.id &&
          (ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) ||
            rdv.pointagesZone.length > 0 ||
            (rdv.dateDebut < creneau.fin && rdv.dateFin > creneau.debut))
      );
      const indisponible = indisponibilites.some(
        (absence) =>
          absence.mecanicienId === mec.id &&
          absence.dateDebut < creneau.fin &&
          absence.dateFin > creneau.debut
      );
      return !conflit && !indisponible;
    });

    if (!mecanicienLibre) continue;

    creneauxDisponibles.push({
      dateDebut: creneau.debut,
      dateFin: creneau.fin,
      traveeId: traveeLibre.id,
      traveeNom: traveeLibre.nom,
      traveeType: traveeLibre.zones[0]?.type === "FOSSE" ? "FOSSE" : "SOL",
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
  kilometrageAuRdv?: number | null;
}

function validerCreneau(params: ReserverCreneauParams): void {
  const dureeAttendue = DUREES_INTERVENTION[params.typeIntervention];
  const debut = params.dateDebut;
  const fin = params.dateFin;
  const horaires = getWorkshopHours(debut);
  const debutMinutes = debut.getHours() * 60 + debut.getMinutes();
  const finMinutes = fin.getHours() * 60 + fin.getMinutes();

  if (
    Number.isNaN(debut.getTime()) ||
    Number.isNaN(fin.getTime()) ||
    !horaires ||
    params.dureeMinutes !== dureeAttendue ||
    fin.getTime() - debut.getTime() !== dureeAttendue * 60_000 ||
    debut < new Date(Date.now() + DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000) ||
    debutMinutes % 30 !== 0 ||
    debut.getSeconds() !== 0 ||
    debut.getMilliseconds() !== 0 ||
    debutMinutes < horaires.debut * 60 ||
    finMinutes > horaires.fin * 60 ||
    debut.toDateString() !== fin.toDateString()
  ) {
    throw new Error("CRENEAU_INVALIDE");
  }
}

export async function reserverCreneauDansTransaction(
  tx: Prisma.TransactionClient,
  params: ReserverCreneauParams
) {
  validerCreneau(params);

  const [travee, mecanicien] = await Promise.all([
    tx.travee.findFirst({
      where: {
        id: params.traveeId,
        estActive: true,
        ...(params.configurationArrivee === "ATTELE" ? { accepteAttele: true } : {}),
      },
    }),
    tx.mecanicien.findFirst({
      where: { id: params.mecanicienId, estActif: true, estDisponible: true },
    }),
  ]);
  if (!travee || !mecanicien) throw new Error("RESSOURCE_INDISPONIBLE");

  await assertTraveeHasNoActivePointage(tx, params.traveeId);
  await assertReportResourcesAvailable(tx, params.dateDebut, params.dateFin, {
    traveeId: params.traveeId, mecanicienId: params.mecanicienId,
  });
  const conflitTravee = await tx.rendezVous.findFirst({
    where: {
      traveeId: params.traveeId,
      ...occupyingAppointments(params.dateDebut, params.dateFin),
    },
  });
  if (conflitTravee) throw new Error("EMPLACEMENT_OCCUPE");

  const conflitMecanicien = await tx.rendezVous.findFirst({
    where: {
      mecanicienId: params.mecanicienId,
      ...occupyingAppointments(params.dateDebut, params.dateFin),
    },
  });
  if (conflitMecanicien) throw new Error("CONFLIT_MECANICIEN");

  const indisponibilite = await tx.indisponibiliteMecanicien.findFirst({
    where: {
      mecanicienId: params.mecanicienId,
      dateDebut: { lt: params.dateFin },
      dateFin: { gt: params.dateDebut },
    },
  });
  if (indisponibilite) throw new Error("CONFLIT_MECANICIEN");

  const numeroTicket = `MAN-${new Date().getFullYear()}-${String((await tx.rendezVous.count()) + 1).padStart(4, "0")}`;
  return tx.rendezVous.create({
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
      kilometrageAuRdv: params.kilometrageAuRdv ?? null,
      tempsPrevuRdvMin: params.dureeMinutes,
      heureRestitutionPrevue: params.dateFin,
      statut: StatutRDV.CONFIRME,
    },
    include: {
      client: true,
      camion: true,
      travee: true,
      mecanicien: true,
    },
  });
}

/**
 * Réserve un créneau de manière atomique pour empêcher tout doublon simultané.
 */
export async function reserverCreneau(params: ReserverCreneauParams) {
  return prisma.$transaction(
    (tx) => reserverCreneauDansTransaction(tx, params),
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function replanifierRendezVous(
  token: string,
  creneau: Pick<CreneauDisponible, "dateDebut" | "dateFin" | "traveeId" | "mecanicienId" | "dureeMinutes">
) {
  return prisma.$transaction(async (tx) => {
    const rdv = await tx.rendezVous.findUnique({
      where: { tokenAnnulation: token },
    });
    if (!rdv) throw new Error("RDV_INCONNU");
    if (
      rdv.statut !== StatutRDV.CONFIRME ||
      rdv.dateDebut.getTime() < Date.now() + DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000
    ) {
      throw new Error("MODIFICATION_NON_AUTORISEE");
    }

    const params: ReserverCreneauParams = {
      clientId: rdv.clientId,
      camionId: rdv.camionId,
      traveeId: creneau.traveeId,
      mecanicienId: creneau.mecanicienId,
      typeIntervention: rdv.typeIntervention,
      configurationArrivee: rdv.configurationArrivee,
      descriptionPanne: rdv.descriptionPanne,
      photoUrl: rdv.photoUrl,
      dateDebut: creneau.dateDebut,
      dateFin: creneau.dateFin,
      dureeMinutes: creneau.dureeMinutes,
      kilometrageAuRdv: rdv.kilometrageAuRdv,
    };
    validerCreneau(params);

    const [travee, mecanicien] = await Promise.all([
      tx.travee.findFirst({
        where: {
          id: params.traveeId,
          estActive: true,
          ...(params.configurationArrivee === "ATTELE" ? { accepteAttele: true } : {}),
        },
      }),
      tx.mecanicien.findFirst({
        where: { id: params.mecanicienId, estActif: true, estDisponible: true },
      }),
    ]);
    if (!travee || !mecanicien) throw new Error("RESSOURCE_INDISPONIBLE");
    await assertTraveeHasNoActivePointage(tx, params.traveeId);
    await assertReportResourcesAvailable(tx, params.dateDebut, params.dateFin, {
      traveeId: params.traveeId, mecanicienId: params.mecanicienId, rendezVousId: rdv.id,
    });

    const indisponibilite = await tx.indisponibiliteMecanicien.findFirst({
      where: {
        mecanicienId: params.mecanicienId,
        dateDebut: { lt: params.dateFin },
        dateFin: { gt: params.dateDebut },
      },
    });
    if (indisponibilite) throw new Error("RESSOURCE_INDISPONIBLE");

    const conflictTravee = await tx.rendezVous.findFirst({
      where: {
        id: { not: rdv.id },
        traveeId: params.traveeId,
        ...occupyingAppointments(params.dateDebut, params.dateFin),
      },
    });
    if (conflictTravee) throw new Error("EMPLACEMENT_OCCUPE");
    const conflict = await tx.rendezVous.findFirst({
      where: {
        id: { not: rdv.id },
        mecanicienId: params.mecanicienId,
        ...occupyingOrOverlappingAppointments(params.dateDebut, params.dateFin),
      },
    });
    if (conflict) throw new Error("CONFLIT_REPLANIFICATION");

    return tx.rendezVous.update({
      where: { id: rdv.id },
      data: {
        traveeId: params.traveeId,
        mecanicienId: params.mecanicienId,
        dateDebut: params.dateDebut,
        dateFin: params.dateFin,
        heureRestitutionPrevue: params.dateFin,
      },
      include: { client: true, camion: true, travee: true, mecanicien: true },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function annulerRendezVous(token: string) {
  return prisma.$transaction(async (tx) => {
    const rdv = await tx.rendezVous.findUnique({
      where: { tokenAnnulation: token },
    });
    if (!rdv) throw new Error("RDV_INCONNU");
    if (
      rdv.statut !== StatutRDV.CONFIRME ||
      rdv.dateDebut.getTime() < Date.now() + DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000
    ) {
      throw new Error("MODIFICATION_NON_AUTORISEE");
    }

    return tx.rendezVous.update({
      where: { id: rdv.id },
      data: { statut: StatutRDV.ANNULE },
      include: { client: true, camion: true, travee: true, mecanicien: true },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
