"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type Data = {
  start: string; end: string;
  kpis: { reelMin: number; estimeMin: number; prevuMin: number; respectEstimationPct: number; attenteMoyenneMin: number; occupationPct: number; sessions: number };
  distribution: { dansLesDelais: number; legerDepassement: number; fortDepassement: number };
  evolution: Array<{ label: string; prevu: number; estime: number; reel: number }>;
  classement: Array<{ label: string; passages: number; ecart: number }>;
  classementInterventions: Array<{ label: string; passages: number; ecart: number }>;
  zonesActives: number; pointagesAVerifier: number;
};
type Period = "semaine" | "mois" | "trimestre";

const hours = (minutes: number) => `${(minutes / 60).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h`;

export default function DgDashboard() {
  const [period, setPeriod] = useState<Period>("semaine");
  const [type, setType] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period });
      if (type) params.set("type", type);
      const response = await fetch(`/api/sav/pointage/analytics?${params}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Chargement impossible.");
      setData(result);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, [period, type]);

  useEffect(() => { void load(); }, [load]);

  const exportUrl = `/api/sav/pointage/export?period=${period}${type ? `&type=${type}` : ""}`;
  const barsMax = Math.max(1, ...(data?.evolution.flatMap((item) => [item.prevu, item.estime, item.reel]) ?? [1]));
  const totalDistribution = data ? data.distribution.dansLesDelais + data.distribution.legerDepassement + data.distribution.fortDepassement : 0;

  return <div className="space-y-5 print:bg-white">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-slate-600">Comparaison des temps et occupation</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Select aria-label="Période" value={period} onChange={(event) => setPeriod(event.target.value as Period)} className="w-auto"><option value="semaine">7 derniers jours</option><option value="mois">30 derniers jours</option><option value="trimestre">90 derniers jours</option></Select>
          <Select aria-label="Type de zone" value={type} onChange={(event) => setType(event.target.value)} className="w-auto"><option value="">Toutes les zones</option><option value="TRAVEE">Travées</option><option value="FOSSE">Fosses</option><option value="POSTE">Postes</option></Select>
          <a href={exportUrl}><Button className="bg-[#00843D] text-white hover:bg-[#006b31]"><Download className="h-4 w-4" /> Export CSV</Button></a>
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Export PDF</Button>
          <Button variant="outline" size="icon" aria-label="Actualiser" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{error}</div>}
      <p className="text-xs text-slate-500">Période du {data ? new Date(data.start).toLocaleDateString("fr-FR") : "—"} au {data ? new Date(data.end).toLocaleDateString("fr-FR") : "—"} · {data?.kpis.sessions ?? 0} passages · {data?.zonesActives ?? 0} zones actives</p>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Heures réel / estimé / prévu RDV" value={`${hours(data?.kpis.reelMin ?? 0)} / ${hours(data?.kpis.estimeMin ?? 0)} / ${hours(data?.kpis.prevuMin ?? 0)}`} detail="Totaux des passages inclus dans la période" />
        <Kpi label="Respect des estimations" value={`${data?.kpis.respectEstimationPct ?? 0} %`} detail="Passages clos sans dépassement" />
        <Kpi label="Attente moyenne avant entrée" value={`${data?.kpis.attenteMoyenneMin ?? 0} min`} detail="Arrivée atelier → premier pointage" />
        <Kpi label="Taux d’occupation des zones" value={`${data?.kpis.occupationPct ?? 0} %`} detail={`${data?.pointagesAVerifier ?? 0} pointage(s) à vérifier`} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-bold text-slate-900">Évolution des trois temps</h2><p className="text-xs text-slate-500">Minutes cumulées par jour ou période de la sélection</p></div><div className="flex gap-3 text-xs"><Legend color="bg-blue-600" label="Prévu RDV" /><Legend color="bg-violet-600" label="Estimé tech." /><Legend color="bg-emerald-600" label="Réel" /></div></div>
        <div className="mt-5 flex h-64 items-end gap-2 overflow-x-auto border-b border-slate-200 pb-2">
          {data?.evolution.map((item, index) => <div key={`${item.label}-${index}`} className="flex h-full min-w-12 flex-1 flex-col items-center justify-end">
            <div className="flex h-[88%] w-full items-end justify-center gap-0.5">
              <Bar value={item.prevu} max={barsMax} color="bg-blue-600" />
              <Bar value={item.estime} max={barsMax} color="bg-violet-600" />
              <Bar value={item.reel} max={barsMax} color="bg-emerald-600" />
            </div><span className="mt-2 text-center text-[10px] text-slate-500">{item.label}</span>
          </div>)}
          {!data?.evolution.length && <p className="m-auto text-sm text-slate-500">Aucune donnée sur cette période.</p>}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-bold text-slate-900">Répartition des passages terminés</h2><p className="text-xs text-slate-500">Écart entre durée réelle et estimation technicien</p>
          <div className="mt-4 space-y-3">
            <Distribution label="Dans les délais" count={data?.distribution.dansLesDelais ?? 0} total={totalDistribution} color="bg-emerald-600" />
            <Distribution label="Léger dépassement (≤ 20 %)" count={data?.distribution.legerDepassement ?? 0} total={totalDistribution} color="bg-orange-500" />
            <Distribution label="Fort dépassement (> 20 %)" count={data?.distribution.fortDepassement ?? 0} total={totalDistribution} color="bg-red-600" />
            {totalDistribution === 0 && <p className="text-sm text-slate-500">Aucun passage clôturé dans la période.</p>}
          </div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-bold text-slate-900">Écarts par zone et intervention</h2><p className="text-xs text-slate-500">Écart réel − estimation courante, heures cumulées</p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {[["Zones", data?.classement ?? []], ["Interventions", data?.classementInterventions ?? []]].map(([heading, items]) => <div key={heading as string}><h3 className="mb-2 text-sm font-bold text-slate-700">{heading as string}</h3><div className="space-y-2">{(items as Data["classement"]).map((row) => <div key={row.label} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2"><div><p className="text-sm font-semibold">{row.label}</p><p className="text-xs text-slate-500">{row.passages} passage(s)</p></div><strong className={`text-sm ${row.ecart > 0 ? "text-red-700" : "text-green-700"}`}>{row.ecart > 0 ? "+" : ""}{hours(row.ecart)}</strong></div>)}</div></div>)}
          </div>
        </article>
      </section>
      <p className="text-xs text-slate-500 print:hidden">Les durées réelles des sessions ouvertes sont calculées jusqu&apos;à l&apos;instant présent. Les urgences sans RDV sont exclues des heures prévues TruckSlot.</p>
  </div>;
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-3 text-2xl font-black text-[#1e3a5f]">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p></article>;
}
function Legend({ color, label }: { color: string; label: string }) {
  return <span className="flex items-center gap-1"><i className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}</span>;
}
function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return <div title={`${value} min`} className={`w-2.5 rounded-t ${color}`} style={{ height: `${Math.max(value ? 2 : 0, value / max * 100)}%` }} />;
}
function Distribution({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const percentage = total ? Math.round(count / total * 100) : 0;
  return <div><div className="mb-1 flex justify-between text-sm"><span>{label}</span><strong>{count} · {percentage}%</strong></div><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} /></div></div>;
}
