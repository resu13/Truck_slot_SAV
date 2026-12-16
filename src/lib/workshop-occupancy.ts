import { Prisma, StatutRDV } from "@prisma/client";

export const ACTIVE_POINTAGE_STATUSES = ["EN_COURS", "A_VERIFIER"] as const;
export const ACTIVE_INTERVENTION_STATUSES: StatutRDV[] = [StatutRDV.EN_COURS, StatutRDV.EN_COURS_ATELIER];
export const PLANNED_APPOINTMENT_STATUSES: StatutRDV[] = [StatutRDV.CONFIRME, StatutRDV.ARRIVE];

function activeAppointmentConditions(): Prisma.RendezVousWhereInput[] {
  return [
    { statut: { in: ACTIVE_INTERVENTION_STATUSES } },
    { pointagesZone: { some: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] } } } },
  ];
}

export function occupyingAppointments(start: Date, end: Date): Prisma.RendezVousWhereInput {
  return {
    OR: [
      ...activeAppointmentConditions(),
      {
        statut: { in: PLANNED_APPOINTMENT_STATUSES },
        dateDebut: { lt: end },
        dateFin: { gt: start },
      },
    ],
  };
}

export function occupyingOrOverlappingAppointments(start: Date, end: Date): Prisma.RendezVousWhereInput {
  return {
    OR: [
      occupyingAppointments(start, end),
      {
        statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
        dateDebut: { lt: end },
        dateFin: { gt: start },
      },
    ],
  };
}

export function activeOrFutureAppointments(now: Date): Prisma.RendezVousWhereInput {
  return {
    OR: [
      ...activeAppointmentConditions(),
      { statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] }, dateFin: { gt: now } },
    ],
  };
}

export async function findTechnicianConflicts(
  tx: Prisma.TransactionClient,
  mecanicienId: string,
  rendezVousId: string,
  start: Date,
  end: Date,
) {
  const [technicien, report, rdv, absence] = await Promise.all([
    tx.mecanicien.findUnique({ where: { id: mecanicienId }, select: { nom: true, estActif: true, estDisponible: true } }),
    tx.reportPlanning.findFirst({
      where: {
        mecanicienId, statut: "RESERVE", dateDebut: { lt: end }, dateFin: { gt: start },
        OR: [{ rendezVousId: null }, { rendezVousId: { not: rendezVousId } }],
      },
      select: { id: true, dateDebut: true, dateFin: true },
    }),
    tx.rendezVous.findFirst({
      where: { id: { not: rendezVousId }, mecanicienId, ...occupyingAppointments(start, end) },
      select: { id: true, dateDebut: true, dateFin: true },
    }),
    tx.indisponibiliteMecanicien.findFirst({
      where: { mecanicienId, dateDebut: { lt: end }, dateFin: { gt: start } },
      select: { id: true, dateDebut: true, dateFin: true },
    }),
  ]);
  const conflits: Array<{ source: string; id: string; dateDebut: Date; dateFin: Date | null }> = [];
  if (report) conflits.push({ source: "report", ...report });
  if (rdv) conflits.push({ source: "rendezVous", ...rdv });
  if (absence) conflits.push({ source: "indisponibilite", ...absence });
  if (!technicien || !technicien.estActif || !technicien.estDisponible) {
    conflits.push({ source: "technicien_indisponible", id: mecanicienId, dateDebut: start, dateFin: end });
  }
  return { nom: technicien?.nom ?? null, conflits };
}

export async function assertTraveeHasNoActivePointage(
  tx: Prisma.TransactionClient,
  traveeId: string,
) {
  const occupant = await tx.pointageZone.findFirst({
    where: { zone: { traveeId }, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
    select: { id: true },
  });
  if (occupant) throw new Error("EMPLACEMENT_OCCUPE");
}
