import { Prisma, StatutRDV } from "@prisma/client";
import { prisma } from "./prisma";
import { getWorkshopHours, nextWorkshopDay } from "./workshop-hours";
import { ACTIVE_INTERVENTION_STATUSES, ACTIVE_POINTAGE_STATUSES } from "./workshop-occupancy";

type Transaction = Prisma.TransactionClient;
const ANNULATION_AUTOMATIQUE = "Annulation automatique du report";
const MAX_PLANNING_CLOCK_SKEW_MS = 2 * 60 * 60 * 1000;

const pointageInclude = {
  zone: { include: { travee: true } },
  camion: true,
  rendezVous: true,
} satisfies Prisma.PointageZoneInclude;

type ActivePointage = Prisma.PointageZoneGetPayload<{ include: typeof pointageInclude }>;
type Candidate = {
  key: string;
  camionId: string;
  rdv: Prisma.RendezVousGetPayload<object> | null;
  pointage: ActivePointage | null;
  attele: boolean;
  blocked: boolean;
};

function overlaps(start: Date, end: Date, otherStart: Date, otherEnd: Date): boolean {
  return start < otherEnd && end > otherStart;
}

async function rattraperJourOuvre(tx: Transaction, now: Date) {
  const todayHours = getWorkshopHours(now);
  const target = todayHours
    ? (() => {
        const debut = new Date(now);
        const fin = new Date(now);
        debut.setHours(todayHours.debut, 0, 0, 0);
        fin.setHours(todayHours.fin, 0, 0, 0);
        return { debut, fin };
      })()
    : nextWorkshopDay(now);
  const previous = new Date(target.debut);
  do {
    previous.setDate(previous.getDate() - 1);
  } while (!getWorkshopHours(previous));
  previous.setHours(getWorkshopHours(previous)!.fin, 0, 0, 0);

  const [pointages, rdvs, targetRdvs, existing, bays, technicians, absences] = await Promise.all([
    tx.pointageZone.findMany({
      where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] }, entreeAt: { lte: now } },
      include: pointageInclude,
      orderBy: { id: "asc" },
    }),
    tx.rendezVous.findMany({
      where: {
        statut: { in: [...ACTIVE_INTERVENTION_STATUSES, StatutRDV.CONFIRME, StatutRDV.ARRIVE] },
        dateDebut: { lte: previous },
      },
      orderBy: { id: "asc" },
    }),
    tx.rendezVous.findMany({
      where: {
        statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
        dateDebut: { lt: target.fin }, dateFin: { gt: target.debut },
      },
    }),
    tx.reportPlanning.findMany({
      where: { OR: [
        { dateDebut: target.debut },
        { dateDebut: { lt: target.fin }, dateFin: { gt: target.debut } },
      ] },
    }),
    tx.travee.findMany({ where: { estActive: true }, orderBy: { id: "asc" } }),
    tx.mecanicien.findMany({ where: { estActif: true, estDisponible: true }, orderBy: { id: "asc" } }),
    tx.indisponibiliteMecanicien.findMany({ where: { dateDebut: { lt: target.fin }, dateFin: { gt: target.debut } } }),
  ]);
  const byRdv = new Map(pointages.filter((p) => p.rendezVousId).map((p) => [p.rendezVousId!, p]));
  const candidates = new Map<string, Candidate>();
  for (const pointage of pointages) {
    if (pointage.entreeAt > previous) continue;
    const rdv = pointage.rendezVous;
    const key = rdv ? `rdv:${rdv.id}` : `camion:${pointage.camionId}`;
    candidates.set(key, {
      key, camionId: pointage.camionId, rdv, pointage,
      attele: rdv ? rdv.configurationArrivee === "ATTELE" : pointage.camion.longueurType === "ATTELE",
      blocked: false,
    });
  }
  for (const rdv of rdvs) {
    const pointage = byRdv.get(rdv.id) ?? null;
    const active = ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut);
    const blocked = !active && Boolean(rdv.traveeId) && pointages.some((p) =>
      p.rendezVousId !== rdv.id && p.zone.traveeId === rdv.traveeId && p.entreeAt <= previous
    );
    if (!active && !blocked) continue;
    const key = `rdv:${rdv.id}`;
    if (!candidates.has(key)) {
      candidates.set(key, { key, camionId: rdv.camionId, rdv, pointage, attele: rdv.configurationArrivee === "ATTELE", blocked: true });
    }
  }

  let crees = 0;
  for (const candidate of candidates.values()) {
    if (existing.some((report) => report.sourceKey === candidate.key && report.dateDebut.getTime() === target.debut.getTime())) continue;
    const pointage = candidate.pointage;
    const ownBay = pointage?.zone.traveeId ? bays.find((bay) => bay.id === pointage.zone.traveeId) : null;
    const occupied = existing.filter((report) => report.statut === "RESERVE");
    const bay = !candidate.blocked && ownBay && (!candidate.attele || ownBay.accepteAttele) &&
      !targetRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.traveeId === ownBay.id) &&
      !occupied.some((report) => report.traveeId === ownBay.id) &&
      !pointages.some((p) => p.id !== pointage?.id && p.zone.traveeId === ownBay.id) &&
      !rdvs.some((rdv) => rdv.id !== candidate.rdv?.id && ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) && rdv.traveeId === ownBay.id)
      ? ownBay : null;
    const zone = !candidate.blocked && pointage?.zone && !pointage.zone.traveeId &&
      pointage.zone.active && !candidate.attele && !occupied.some((report) => report.zoneId === pointage.zone.id)
      ? pointage.zone : null;
    const technician = [...technicians]
      .sort((a, b) => Number(b.id === candidate.rdv?.mecanicienId) - Number(a.id === candidate.rdv?.mecanicienId))
      .find((tech) =>
        !targetRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.mecanicienId === tech.id) &&
        !occupied.some((report) => report.mecanicienId === tech.id) &&
        !rdvs.some((rdv) => rdv.id !== candidate.rdv?.id && ACTIVE_INTERVENTION_STATUSES.includes(rdv.statut) && rdv.mecanicienId === tech.id) &&
        !pointages.some((p) => p.id !== pointage?.id && p.rendezVous?.mecanicienId === tech.id) &&
        !absences.some((absence) => absence.mecanicienId === tech.id)
      );
    const reserved = Boolean((bay || zone) && technician);
    const created = await tx.reportPlanning.create({
      data: {
        sourceKey: candidate.key, dateDebut: target.debut, dateFin: target.fin,
        camionId: candidate.camionId, rendezVousId: candidate.rdv?.id ?? null,
        pointageId: pointage?.id ?? null, zoneId: reserved ? pointage?.zone.id ?? null : null,
        traveeId: reserved ? bay?.id ?? null : null, mecanicienId: reserved ? technician!.id : null,
        statut: reserved ? "RESERVE" : "A_PLANIFIER",
        motif: candidate.blocked ? "Rattrapage à vérifier" : "Suite intervention",
      },
    });
    existing.push(created);
    crees++;
  }
  return crees;
}

export async function annulerReportsSansPointageActif(tx: Transaction, rendezVousId: string, now: Date) {
  const active = await tx.pointageZone.findFirst({
    where: { rendezVousId, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
    select: { id: true },
  });
  if (!active) {
    await tx.reportPlanning.updateMany({
      where: { rendezVousId, dateFin: { gt: now }, statut: { not: "ANNULE" } },
      data: { statut: "ANNULE" },
    });
  }
}

async function runReportsPlanningTransaction(requestedNow?: Date) {
  return prisma.$transaction(async (tx) => {
    const [databaseClock] = await tx.$queryRaw<Array<{ now: Date }>>`
      SELECT CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS now
    `;
    let now = requestedNow ?? databaseClock.now;
    const [lock] = await tx.$queryRaw<Array<{ acquis: boolean }>>`
      SELECT pg_try_advisory_xact_lock(791631, 441) AS acquis
    `;
    if (!lock.acquis) {
      return {
        crees: 0,
        reserves: 0,
        aPlanifier: 0,
        rattrapes: 0,
        evalueJusqua: now,
        dejaEnCours: true as const,
      };
    }
    const checkpoint = await tx.$queryRaw<Array<{ derniereReussite: Date }>>`
      SELECT "derniereReussite" FROM "ReportPlanningCheckpoint" WHERE id = 1
    `;
    if (checkpoint[0] && checkpoint[0].derniereReussite > now) {
      const clockSkewMs = checkpoint[0].derniereReussite.getTime() - now.getTime();
      if (clockSkewMs > MAX_PLANNING_CLOCK_SKEW_MS) {
        throw new Error(
          `HORLOGE_PLANNING_INVALIDE checkpoint=${checkpoint[0].derniereReussite.toISOString()} now=${now.toISOString()} ecartMs=${clockSkewMs}`
        );
      }
      now = checkpoint[0].derniereReussite;
    }
    const rattrapes = await rattraperJourOuvre(tx, now);
    const futureReports = await tx.reportPlanning.findMany({
      where: { dateFin: { gt: now }, statut: { not: "ANNULE" } },
      include: { rendezVous: true, pointage: true },
    });
    for (const report of futureReports) {
      const activePointage = report.rendezVousId
        ? await tx.pointageZone.findFirst({
            where: { rendezVousId: report.rendezVousId, statut: { in: [...ACTIVE_POINTAGE_STATUSES] } },
            select: { id: true },
          })
        : report.pointage && ACTIVE_POINTAGE_STATUSES.some((status) => status === report.pointage!.statut)
          ? report.pointage
          : null;
      const openRdv = report.rendezVous && ["CONFIRME", "ARRIVE", "EN_COURS", "EN_COURS_ATELIER"].includes(report.rendezVous.statut);
      if (!activePointage && !openRdv) {
        await tx.reportPlanning.update({ where: { id: report.id }, data: { statut: "ANNULE", motif: ANNULATION_AUTOMATIQUE } });
      }
    }

    const hours = getWorkshopHours(now);
    if (!hours) {
      await tx.$executeRaw`
        INSERT INTO "ReportPlanningCheckpoint" (id, "derniereReussite") VALUES (1, ${now})
        ON CONFLICT (id) DO UPDATE SET "derniereReussite" = EXCLUDED."derniereReussite"
      `;
      return { crees: 0, reserves: 0, aPlanifier: 0, rattrapes, evalueJusqua: now, dejaEnCours: false as const };
    }
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const closing = new Date(now);
    closing.setHours(hours.fin, 0, 0, 0);
    const opening = new Date(now);
    opening.setHours(hours.debut, 0, 0, 0);
    const target = nextWorkshopDay(now);
    const [activePointages, activeRdvs, plannedRdvs, travees, mecaniciens, absences, targetRdvs, currentReports] = await Promise.all([
      tx.pointageZone.findMany({
        where: { statut: { in: [...ACTIVE_POINTAGE_STATUSES] }, entreeAt: { lte: now } },
        include: pointageInclude,
      }),
      tx.rendezVous.findMany({
        where: { statut: { in: ACTIVE_INTERVENTION_STATUSES }, dateDebut: { lte: now } },
      }),
      tx.rendezVous.findMany({
        where: {
          statut: { in: [StatutRDV.CONFIRME, StatutRDV.ARRIVE] },
          dateDebut: { lt: closing },
          dateFin: { gt: dayStart },
        },
      }),
      tx.travee.findMany({ where: { estActive: true }, orderBy: { nom: "asc" } }),
      tx.mecanicien.findMany({ where: { estActif: true, estDisponible: true }, orderBy: { nom: "asc" } }),
      tx.indisponibiliteMecanicien.findMany({
        where: { dateDebut: { lt: target.fin }, dateFin: { gt: dayStart } },
      }),
      tx.rendezVous.findMany({
        where: {
          statut: { notIn: [StatutRDV.ANNULE, StatutRDV.CLOTURE] },
          dateDebut: { lt: target.fin }, dateFin: { gt: target.debut },
        },
      }),
      tx.reportPlanning.findMany({
        where: { statut: "RESERVE", dateDebut: { lt: closing }, dateFin: { gt: dayStart } },
      }),
    ]);
    const pointageByRdv = new Map(activePointages.filter((p) => p.rendezVousId).map((p) => [p.rendezVousId!, p]));
    const candidates = new Map<string, Candidate>();
    const nearClosing = now.getTime() >= closing.getTime() - 60 * 60_000;

    for (const rdv of activeRdvs) {
      const pointage = pointageByRdv.get(rdv.id) ?? null;
      const projectedEnd = pointage
        ? new Date(pointage.entreeAt.getTime() + pointage.estimationCouranteMin * 60_000)
        : rdv.dateFin;
      if (nearClosing || projectedEnd > closing) {
        const key = `rdv:${rdv.id}`;
        candidates.set(key, { key, camionId: rdv.camionId, rdv, pointage, attele: rdv.configurationArrivee === "ATTELE", blocked: false });
      }
    }
    for (const pointage of activePointages) {
      const rdv = pointage.rendezVous;
      const projectedEnd = new Date(pointage.entreeAt.getTime() + pointage.estimationCouranteMin * 60_000);
      if (!nearClosing && projectedEnd <= closing) continue;
      const key = rdv ? `rdv:${rdv.id}` : `camion:${pointage.camionId}`;
      candidates.set(key, {
        key, camionId: pointage.camionId, rdv, pointage,
        attele: rdv ? rdv.configurationArrivee === "ATTELE" : pointage.camion.longueurType === "ATTELE",
        blocked: false,
      });
    }

    for (const rdv of plannedRdvs) {
      if (pointageByRdv.has(rdv.id)) continue;
      let hasSlot = false;
      const first = new Date(Math.max(now.getTime(), opening.getTime()));
      first.setSeconds(0, 0);
      first.setMinutes(Math.ceil(first.getMinutes() / 30) * 30);
      for (let start = first; start.getTime() + rdv.dureeMinutes * 60_000 <= closing.getTime(); start = new Date(start.getTime() + 30 * 60_000)) {
        const end = new Date(start.getTime() + rdv.dureeMinutes * 60_000);
        const freeBay = travees.some((bay) =>
          (!rdv.configurationArrivee || rdv.configurationArrivee !== "ATTELE" || bay.accepteAttele) &&
          !activePointages.some((p) => p.zone.traveeId === bay.id) &&
          !activeRdvs.some((active) => active.traveeId === bay.id) &&
          !currentReports.some((report) => report.rendezVousId !== rdv.id && report.traveeId === bay.id && overlaps(start, end, report.dateDebut, report.dateFin)) &&
          !plannedRdvs.some((other) => other.id !== rdv.id && other.traveeId === bay.id && overlaps(start, end, other.dateDebut, other.dateFin))
        );
        const freeTechnician = mecaniciens.some((tech) =>
          !activeRdvs.some((active) => active.mecanicienId === tech.id) &&
          !activePointages.some((pointage) => pointage.rendezVous?.mecanicienId === tech.id) &&
          !currentReports.some((report) => report.rendezVousId !== rdv.id && report.mecanicienId === tech.id && overlaps(start, end, report.dateDebut, report.dateFin)) &&
          !plannedRdvs.some((other) => other.id !== rdv.id && other.mecanicienId === tech.id && overlaps(start, end, other.dateDebut, other.dateFin)) &&
          !absences.some((absence) => absence.mecanicienId === tech.id && overlaps(start, end, absence.dateDebut, absence.dateFin))
        );
        if (freeBay && freeTechnician) { hasSlot = true; break; }
      }
      const blockedNow = rdv.traveeId && (
        activeRdvs.some((active) => active.traveeId === rdv.traveeId && active.id !== rdv.id) ||
        activePointages.some((pointage) => pointage.zone.traveeId === rdv.traveeId && pointage.rendezVousId !== rdv.id)
      );
      if ((nearClosing && blockedNow) || !hasSlot) {
        const key = `rdv:${rdv.id}`;
        candidates.set(key, { key, camionId: rdv.camionId, rdv, pointage: null, attele: rdv.configurationArrivee === "ATTELE", blocked: true });
      }
    }

    await tx.reportPlanning.updateMany({
      where: {
        dateDebut: target.debut, statut: { not: "ANNULE" },
        sourceKey: { notIn: [...candidates.keys()] },
      },
      data: { statut: "ANNULE", motif: ANNULATION_AUTOMATIQUE },
    });

    let reserves = 0;
    let aPlanifier = 0;
    for (const candidate of candidates.values()) {
      const otherReports = await tx.reportPlanning.findMany({
        where: {
          sourceKey: { not: candidate.key }, statut: "RESERVE",
          dateDebut: { lt: target.fin }, dateFin: { gt: target.debut },
        },
      });
      const allowedBays = candidate.pointage?.zone.traveeId
        ? travees.filter((bay) => bay.id === candidate.pointage!.zone.traveeId)
        : candidate.pointage
          ? []
          : candidate.blocked || !candidate.rdv?.traveeId
            ? travees
            : travees.filter((bay) => bay.id === candidate.rdv!.traveeId);
      const bay = allowedBays.find((item) =>
        (!candidate.attele || item.accepteAttele) &&
        !targetRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.traveeId === item.id) &&
        !otherReports.some((report) => report.traveeId === item.id) &&
        !activeRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.traveeId === item.id) &&
        !activePointages.some((pointage) => pointage.id !== candidate.pointage?.id && pointage.zone.traveeId === item.id)
      );
      const ownZone = candidate.pointage?.zone;
      const standaloneZone = ownZone && !ownZone.traveeId && ownZone.active && !candidate.attele &&
        !otherReports.some((report) => report.zoneId === ownZone.id) ? ownZone : null;
      const techs = [...mecaniciens].sort((a, b) =>
        Number(b.id === candidate.rdv?.mecanicienId) - Number(a.id === candidate.rdv?.mecanicienId)
      );
      const technician = techs.find((item) =>
        !targetRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.mecanicienId === item.id) &&
        !otherReports.some((report) => report.mecanicienId === item.id) &&
        !activeRdvs.some((rdv) => rdv.id !== candidate.rdv?.id && rdv.mecanicienId === item.id) &&
        !activePointages.some((pointage) => pointage.id !== candidate.pointage?.id && pointage.rendezVous?.mecanicienId === item.id) &&
        !absences.some((absence) => absence.mecanicienId === item.id && overlaps(target.debut, target.fin, absence.dateDebut, absence.dateFin))
      );
      const reserved = Boolean((bay || standaloneZone) && technician);
      const data = {
        dateFin: target.fin,
        camionId: candidate.camionId,
        rendezVousId: candidate.rdv?.id ?? null,
        pointageId: candidate.pointage?.id ?? null,
        zoneId: reserved ? (standaloneZone?.id ?? candidate.pointage?.zone.id ?? null) : null,
        traveeId: reserved ? bay?.id ?? null : null,
        mecanicienId: reserved ? technician!.id : null,
        statut: reserved ? "RESERVE" as const : "A_PLANIFIER" as const,
        motif: candidate.blocked ? "Dossier bloqué" : "Suite intervention",
      };
      const current = await tx.reportPlanning.findUnique({
        where: { sourceKey_dateDebut: { sourceKey: candidate.key, dateDebut: target.debut } },
      });
      if (current?.statut === "ANNULE" && current.motif !== ANNULATION_AUTOMATIQUE) continue;
      if (current) await tx.reportPlanning.update({ where: { id: current.id }, data });
      else await tx.reportPlanning.create({ data: { sourceKey: candidate.key, dateDebut: target.debut, ...data } });
      if (reserved) reserves++; else aPlanifier++;
    }
    await tx.$executeRaw`
      INSERT INTO "ReportPlanningCheckpoint" (id, "derniereReussite") VALUES (1, ${now})
      ON CONFLICT (id) DO UPDATE SET "derniereReussite" = EXCLUDED."derniereReussite"
    `;
    return { crees: candidates.size, reserves, aPlanifier, rattrapes, evalueJusqua: now, dejaEnCours: false as const };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30_000 });
}

export async function reserverReportsPlanning(now?: Date) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await runReportsPlanningTransaction(now);
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2034" ||
        attempt === 2
      ) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
  throw new Error("Échec inattendu de la synchronisation du planning.");
}

export class ReportResourceConflict extends Error {
  constructor(readonly report: {
    id: string;
    dateDebut: Date;
    dateFin: Date;
    traveeId: string | null;
    zoneId: string | null;
    mecanicienId: string | null;
  }) {
    super("EMPLACEMENT_OCCUPE");
  }
}

export async function assertReportResourcesAvailable(
  tx: Transaction,
  start: Date,
  end: Date,
  resources: { traveeId?: string | null; zoneId?: string | null; mecanicienId?: string | null; rendezVousId?: string | null; camionId?: string | null }
) {
  const clauses: Prisma.ReportPlanningWhereInput[] = [];
  if (resources.traveeId) clauses.push({ traveeId: resources.traveeId });
  if (resources.zoneId) clauses.push({ zoneId: resources.zoneId });
  if (resources.mecanicienId) clauses.push({ mecanicienId: resources.mecanicienId });
  if (!clauses.length) return;
  const conflict = await tx.reportPlanning.findFirst({
    where: {
      statut: "RESERVE", dateDebut: { lt: end }, dateFin: { gt: start },
      AND: [
        { OR: clauses },
        ...(resources.rendezVousId
          ? [{ OR: [
              { AND: [{ rendezVousId: null }, ...(resources.camionId ? [{ camionId: { not: resources.camionId } }] : [])] },
              { rendezVousId: { not: resources.rendezVousId } },
            ] }]
          : resources.camionId
            ? [{ OR: [{ camionId: { not: resources.camionId } }, { rendezVousId: { not: null } }] }]
            : []),
      ],
    },
    select: { id: true, dateDebut: true, dateFin: true, traveeId: true, zoneId: true, mecanicienId: true },
  });
  if (conflict) throw new ReportResourceConflict(conflict);
}
