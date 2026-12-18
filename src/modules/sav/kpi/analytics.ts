import { connection, NextRequest, NextResponse } from "next/server";
import { StatutPointageZone } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canAccessSavSection } from "@/modules/sav/services/permissions";
import { debutHistorique30Jours, deriveParGamme, passageDeriveSelect } from "@/modules/sav/services/historique-derive";
import { libelleEmplacement, typeEmplacement, typesZonesFiltre } from "@/modules/sav/services/emplacements";

type Period = "semaine" | "mois" | "trimestre";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canAccessSavSection(auth.user.role, "directeur")) {
      return NextResponse.json({ error: "Accès au pilotage réservé à la direction." }, { status: 403 });
    }

    const period = (request.nextUrl.searchParams.get("period") ?? "semaine") as Period;
    const typeParam = request.nextUrl.searchParams.get("type");
    const daysByPeriod: Record<Period, number> = { semaine: 7, mois: 30, trimestre: 90 };
    if (!Object.prototype.hasOwnProperty.call(daysByPeriod, period)) {
      return NextResponse.json({ error: "Période invalide." }, { status: 400 });
    }
    const typesZones = typeParam ? typesZonesFiltre(typeParam) : null;
    if (typeParam && !typesZones) {
      return NextResponse.json({ error: "Type de zone invalide." }, { status: 400 });
    }
    const end = new Date();
    const start = new Date(end.getTime() - daysByPeriod[period] * 24 * 60 * 60 * 1000);
    const activeStatus: StatutPointageZone[] = ["EN_COURS", "A_VERIFIER"];
    const [sessions, zones, arrivedAppointments, historique, reportsAPlanifier, reportsReserves] = await Promise.all([
      prisma.pointageZone.findMany({
        where: {
          entreeAt: { lt: end },
          OR: [{ sortieAt: null }, { sortieAt: { gte: start } }],
          ...(typesZones ? { zone: { type: { in: typesZones } } } : {}),
        },
        include: {
          zone: { select: { id: true, nom: true, type: true } },
          rendezVous: { select: { heureArriveeAtelier: true } },
        },
      }),
      prisma.zoneAtelier.findMany({
        where: { active: true, ...(typesZones ? { type: { in: typesZones } } : {}) },
        select: { id: true, type: true },
      }),
      prisma.rendezVous.findMany({
        where: {
          heureArriveeAtelier: { gte: start, lt: end },
          pointagesZone: { some: { entreeAt: { gte: start, lt: end }, ...(typesZones ? { zone: { type: { in: typesZones } } } : {}) } },
        },
        select: {
          heureArriveeAtelier: true,
          pointagesZone: {
            where: { entreeAt: { gte: start, lt: end }, ...(typesZones ? { zone: { type: { in: typesZones } } } : {}) },
            orderBy: { entreeAt: "asc" },
            take: 1,
            select: { entreeAt: true },
          },
        },
      }),
      prisma.pointageZone.findMany({
        where: { sortieAt: { gte: debutHistorique30Jours(end), lte: end }, dureeReelleMin: { not: null } },
        select: passageDeriveSelect,
      }),
      prisma.reportPlanning.count({ where: { statut: "A_PLANIFIER" } }),
      prisma.reportPlanning.count({ where: { statut: "RESERVE", dateFin: { gt: end } } }),
    ]);

    const clippedMinutes = (session: (typeof sessions)[number]) => {
      const from = Math.max(start.getTime(), session.entreeAt.getTime());
      const to = Math.min(end.getTime(), session.sortieAt?.getTime() ?? end.getTime());
      return Math.max(0, Math.round((to - from) / 60_000));
    };
    const totalActual = sessions.reduce((sum, session) => sum + clippedMinutes(session), 0);
    const totalEstimated = sessions.reduce((sum, session) => sum + session.estimationCouranteMin, 0);
    const totalPlanned = sessions.reduce((sum, session) => sum + (session.tempsPrevuRdvMin ?? 0), 0);
    const completed = sessions.filter((session) => session.dureeReelleMin !== null);
    const withinEstimate = completed.filter((session) => (session.ecartExecutionMin ?? 0) <= 0).length;
    const averageWait = arrivedAppointments
      .filter((rdv) => rdv.heureArriveeAtelier && rdv.pointagesZone[0])
      .map((rdv) => (rdv.pointagesZone[0].entreeAt.getTime() - rdv.heureArriveeAtelier!.getTime()) / 60_000)
      .filter((minutes) => minutes >= 0);
    const totalZoneMinutes = zones.length * daysByPeriod[period] * 24 * 60;
    const occupationParType = (["SOL", "FOSSE"] as const).map((type) => {
      const zoneIds = new Set(zones.filter((zone) => typeEmplacement(zone.type) === type).map((zone) => zone.id));
      const nombre = zoneIds.size;
      const minutes = sessions.filter((session) => zoneIds.has(session.zone.id)).reduce((sum, session) => sum + clippedMinutes(session), 0);
      return { type, zones: nombre, occupationPct: nombre ? Math.min(100, Math.round(minutes / (nombre * daysByPeriod[period] * 24 * 60) * 100)) : null };
    }).filter((item) => !typesZones || typesZones.some((type) => typeEmplacement(type) === item.type));
    const distribution = {
      dansLesDelais: completed.filter((s) => (s.ecartExecutionMin ?? 0) <= 0).length,
      legerDepassement: completed.filter((s) => (s.ecartExecutionMin ?? 0) > 0 && (s.ecartExecutionMin ?? 0) <= s.estimationCouranteMin * 0.2).length,
      fortDepassement: completed.filter((s) => (s.ecartExecutionMin ?? 0) > s.estimationCouranteMin * 0.2).length,
    };

    const buckets = new Map<string, { label: string; prevu: number; estime: number; reel: number }>();
    for (let index = 0; index < daysByPeriod[period]; index += period === "semaine" ? 1 : 7) {
      const date = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);
      const key = period === "semaine"
        ? date.toISOString().slice(0, 10)
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      buckets.set(key, {
        label: date.toLocaleDateString("fr-FR", period === "semaine" ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short" }),
        prevu: 0,
        estime: 0,
        reel: 0,
      });
    }
    for (const session of sessions) {
      const date = new Date(Math.max(start.getTime(), session.entreeAt.getTime()));
      const key = period === "semaine"
        ? date.toISOString().slice(0, 10)
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const bucket = buckets.get(key);
      if (!bucket) continue;
      bucket.prevu += session.tempsPrevuRdvMin ?? 0;
      bucket.estime += session.estimationCouranteMin;
      bucket.reel += clippedMinutes(session);
    }

    const rankings = new Map<string, { label: string; passages: number; ecart: number }>();
    const interventionRankings = new Map<string, { label: string; passages: number; ecart: number }>();
    for (const session of sessions) {
      const key = `${session.zone.type}:${session.zone.nom}`;
      const current = rankings.get(key) ?? { label: `${libelleEmplacement(session.zone.type)} · ${session.zone.nom}`, passages: 0, ecart: 0 };
      current.passages += 1;
      current.ecart += session.ecartExecutionMin ?? 0;
      rankings.set(key, current);
      const intervention = interventionRankings.get(session.typeIntervention) ?? {
        label: session.typeIntervention,
        passages: 0,
        ecart: 0,
      };
      intervention.passages += 1;
      intervention.ecart += session.ecartExecutionMin ?? 0;
      interventionRankings.set(session.typeIntervention, intervention);
    }

    return NextResponse.json({
      period,
      start: start.toISOString(),
      end: end.toISOString(),
      kpis: {
        reelMin: totalActual,
        estimeMin: totalEstimated,
        prevuMin: totalPlanned,
        respectEstimationPct: completed.length ? Math.round((withinEstimate / completed.length) * 100) : 0,
        attenteMoyenneMin: averageWait.length ? Math.round(averageWait.reduce((a, b) => a + b, 0) / averageWait.length) : 0,
        occupationPct: totalZoneMinutes ? Math.min(100, Math.round((totalActual / totalZoneMinutes) * 100)) : 0,
        sessions: sessions.length,
      },
      distribution,
      evolution: [...buckets.values()],
      classement: [...rankings.values()].sort((a, b) => b.ecart - a.ecart).slice(0, 8),
      classementInterventions: [...interventionRankings.values()].sort((a, b) => b.ecart - a.ecart),
      zonesActives: zones.length,
      pointagesAVerifier: sessions.filter((s) => s.statut === "A_VERIFIER").length,
      sessionsOuvertes: sessions.filter((s) => activeStatus.includes(s.statut)).length,
      occupationParType,
      deriveHistorique: deriveParGamme(historique),
      reports: { aPlanifier: reportsAPlanifier, reserves: reportsReserves },
    });
  } catch (error) {
    console.error("Erreur GET /api/sav/pointage/analytics:", error);
    return NextResponse.json({ error: "Impossible de calculer les indicateurs atelier." }, { status: 500 });
  }
}
