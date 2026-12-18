"use client";

import Link from "next/link";
import { Fragment, type ReactNode, useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock3, RefreshCw, ShieldAlert, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AtelierRole } from "@/lib/auth/atelier-role";
import { pointageColor } from "@/modules/sav/services/pointage-progress";
import { roleActions } from "../config/role-panels";
import { DeriveHistorique, type DeriveHistoriqueData } from "./DeriveHistorique";
import { libelleEmplacement } from "../services/emplacements";
import type { TypeZoneAtelier } from "@prisma/client";

type Active = {
  id: string; camionId: string; zone: { id: string; nom: string; type: TypeZoneAtelier };
  entreeAt: string; estimationCouranteMin: number; estimationInitialeMin: number;
  tempsPrevuRdvMin: number | null; ecartPlanificationMin: number | null;
  statut: string; rendezVous: { numeroTicket: string; heureRestitutionPrevue: string | null } | null;
  camion: { immatriculation: string; marque: string; modele: string; client: { raisonSociale: string } };
};
type State = { pointages: Active[]; seuilVerificationHeures: number; deriveHistorique: DeriveHistoriqueData };
type Correction = { champ: string; valeur: string; motif: string };

const minutesElapsed = (date: string, now: number) => Math.max(0, Math.floor((now - new Date(date).getTime()) / 60_000));
const fmt = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
const localDateTime = (value: string) => {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export function updateCorrection(current: Record<string, Correction>, entry: Pick<Active, "id" | "entreeAt">, key: keyof Correction, value: string) {
  const correction = current[entry.id] ?? { champ: "entreeAt", valeur: localDateTime(entry.entreeAt), motif: "" };
  return { ...current, [entry.id]: { ...correction, [key]: value } };
}

export default function PilotageClient({ userRole, canRegulate }: { userRole: AtelierRole; canRegulate: boolean }) {
  const [state, setState] = useState<State | null>(null);
  const [now, setNow] = useState(Date.now());
  const [correctionId, setCorrectionId] = useState<string | null>(null);
  const [corrections, setCorrections] = useState<Record<string, Correction>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/sav/pointage", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Chargement impossible.");
      setState(data);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const poll = window.setInterval(() => void load(), 15_000);
    const tick = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => { window.clearInterval(poll); window.clearInterval(tick); };
  }, [load]);

  const sessions = state?.pointages ?? [];
  const overdue = sessions.filter((entry) => minutesElapsed(entry.entreeAt, now) > entry.estimationCouranteMin);
  const returnRisks = sessions.filter((entry) => {
    const returnAt = entry.rendezVous?.heureRestitutionPrevue;
    return returnAt && new Date(entry.entreeAt).getTime() + entry.estimationCouranteMin * 60_000 >= new Date(returnAt).getTime();
  });
  const toVerify = sessions.filter((entry) => entry.statut === "A_VERIFIER");
  const permissions = roleActions(userRole);

  async function correct(id: string) {
    if (!canRegulate) return;
    const entry = sessions.find((session) => session.id === id);
    if (!entry) {
      setError("Ce pointage n'est plus disponible. Actualisez la vue.");
      return;
    }
    const value = corrections[id] ?? { champ: "entreeAt", valeur: localDateTime(entry.entreeAt), motif: "" };
    setError(null);
    try {
      const response = await fetch("/api/sav/pointage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CORRIGER", pointageId: id, champ: value.champ, nouvelleValeur: value.champ.endsWith("At") ? new Date(value.valeur).toISOString() : value.valeur, motif: value.motif }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Correction impossible.");
      setCorrectionId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Correction impossible.");
    }
  }

  const setField = (entry: Active, key: keyof Correction, value: string) =>
    setCorrections((current) => updateCorrection(current, entry, key, value));

  return <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-600">Suivi opérationnel en direct · mise à jour toutes les 15 secondes</p>
        <div className="flex items-center gap-2">
          {!canRegulate && <span className="text-xs text-slate-500">Mode lecture seule · {userRole}</span>}
          <Button variant="outline" size="sm" aria-label="Actualiser" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{error}</div>}
      <section id="alertes" className="grid scroll-mt-24 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Truck />} label="Camions en cours" value={state ? sessions.length : "—"} tone="blue" />
        <Kpi icon={<Clock3 />} label="Dépassement estimation" value={state ? overdue.length : "—"} tone="red" detail="Chronomètre supérieur à l'estimation courante" />
        <Kpi icon={<AlertTriangle />} label="Risque restitution" value={state ? returnRisks.length : "—"} tone="orange" detail="Fin estimée après l'heure de restitution" />
        <Kpi icon={<ShieldAlert />} label="Pointages à vérifier" value={state ? toVerify.length : "—"} tone="purple" detail={`Seuil : ${state?.seuilVerificationHeures ?? "…"} h`} />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4"><div><h2 className="font-bold text-slate-900">Camions par fosse et emplacement au sol</h2><p className="text-xs text-slate-500">Valeurs réelles en continu</p></div><Link href="/sav/pointage"><Button variant="outline">Ouvrir pointage</Button></Link></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Camion / RDV</th><th className="p-3">Zone</th><th className="p-3">Prévu RDV</th><th className="p-3">Estimé atelier</th><th className="p-3">Réel / progression</th><th className="p-3">Restitution</th><th className="p-3">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((entry) => {
                const elapsed = minutesElapsed(entry.entreeAt, now);
                const rawProgress = Math.round(elapsed / entry.estimationCouranteMin * 100);
                const progress = Math.min(100, rawProgress);
                const progressColor = pointageColor(elapsed, entry.estimationCouranteMin);
                const color = progressColor === "red" ? "bg-red-600" : progressColor === "orange" ? "bg-orange-500" : "bg-green-600";
                const correction = corrections[entry.id] ?? { champ: "entreeAt", valeur: localDateTime(entry.entreeAt), motif: "" };
                return <Fragment key={entry.id}><tr id={`pointage-${entry.id}`} className={entry.statut === "A_VERIFIER" ? "bg-amber-50" : ""}>
                  <td className="p-3"><strong>{entry.camion.immatriculation}</strong><p className="text-xs text-slate-500">{entry.camion.marque} {entry.camion.modele} · {entry.rendezVous?.numeroTicket ?? "Urgence"}</p><p className="text-xs text-slate-500">{entry.camion.client.raisonSociale}</p></td>
                  <td className="p-3 font-medium">{libelleEmplacement(entry.zone.type)} · {entry.zone.nom}{entry.statut === "A_VERIFIER" && <span className="ml-1 rounded bg-amber-200 px-1.5 py-0.5 text-xs text-amber-900">À vérifier</span>}</td>
                  <td className="p-3">{entry.tempsPrevuRdvMin ? `${entry.tempsPrevuRdvMin} min` : "—"}</td>
                  <td className="p-3">{entry.estimationCouranteMin} min<p className="text-xs text-slate-500">initiale {entry.estimationInitialeMin} min</p><p className="text-xs text-slate-500">écart planif. {entry.ecartPlanificationMin === null ? "—" : `${entry.ecartPlanificationMin > 0 ? "+" : ""}${entry.ecartPlanificationMin} min`}</p></td>
                  <td className="p-3"><div className="flex items-baseline gap-2"><strong className="font-mono text-lg">{fmt(elapsed)}</strong><span className="text-xs text-slate-500">{progress}%</span></div><div className="mt-1 h-2 w-40 overflow-hidden rounded bg-slate-100"><div className={`h-full ${color}`} style={{ width: `${progress}%` }} /></div></td>
                  <td className="p-3">{entry.rendezVous?.heureRestitutionPrevue ? new Date(entry.rendezVous.heureRestitutionPrevue).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—"}{returnRisks.some((risk) => risk.id === entry.id) && <p className="text-xs font-bold text-red-700">Risque de retard</p>}</td>
                  <td className="p-3"><RegularisationAction canRegulate={canRegulate} onOpen={() => setCorrectionId(correctionId === entry.id ? null : entry.id)} /></td>
                </tr>{correctionId === entry.id && canRegulate && <tr><td colSpan={7} className="bg-amber-50 p-3">
                  <RegularisationForm canRegulate={canRegulate} canEstimate={permissions.estimate} correction={correction}
                    onChampChange={(champ) => { setField(entry, "champ", champ); setField(entry, "valeur", champ === "estimationCouranteMin" ? String(entry.estimationCouranteMin) : champ === "sortieAt" ? localDateTime(new Date(now - 60_000).toISOString()) : localDateTime(entry.entreeAt)); }}
                    onValeurChange={(valeur) => setField(entry, "valeur", valeur)}
                    onMotifChange={(motif) => setField(entry, "motif", motif)}
                    onSubmit={() => void correct(entry.id)} />
                </td></tr>}</Fragment>;
              })}
              {state && sessions.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-slate-500">Aucun camion actuellement en zone.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <aside aria-label="Supervision déterministe" className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
        <header><h2 className="text-sm font-extrabold uppercase tracking-wide">Supervision &amp; régularisation</h2><p className="mt-1 text-xs text-cyan-300">Calcul déterministe · pointages atelier</p></header>
        <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
          <h3 className="text-sm font-bold">Écarts estimé / réel</h3>
          {!state ? <p className="mt-2 text-xs text-slate-300">Chargement…</p> : overdue.length ? <ul className="mt-2 space-y-1 text-xs text-amber-200">
            {overdue.map((entry) => <li key={entry.id}>{entry.camion.immatriculation} · {entry.zone.nom} : +{minutesElapsed(entry.entreeAt, now) - entry.estimationCouranteMin} min</li>)}
          </ul> : <p className="mt-2 text-xs text-slate-300">Aucun dépassement actuellement.</p>}
        </section>
        <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
          <h3 className="text-sm font-bold">File à vérifier · {state ? toVerify.length : "…"}</h3>
          <p className="mt-1 text-xs text-slate-300">Seuil configuré : {state?.seuilVerificationHeures ?? "…"} h (1–72 h). Toute régularisation exige un motif.</p>
          <ul className="mt-2 space-y-2">{toVerify.map((entry) => <li key={entry.id} className="text-xs">
            <a href={`#pointage-${entry.id}`} className="text-cyan-300 underline" onClick={() => { if (canRegulate) setCorrectionId(entry.id); }}>
              {entry.camion.immatriculation} · {entry.zone.nom}{canRegulate ? " · Régulariser" : " · Consulter"}
            </a>
          </li>)}</ul>
        </section>
        <DeriveHistorique data={state?.deriveHistorique} />
        <section className="space-y-2 rounded-lg border border-slate-700 bg-slate-800 p-3 text-xs">
          <h3 className="text-sm font-bold">Raccourcis</h3>
          {permissions.configure && <Link className="block text-cyan-300 underline" href="/atelier/parametres">Paramètres</Link>}
          {permissions.managementViews && <><Link className="block text-cyan-300 underline" href="/atelier/historique">Historique</Link><Link className="block text-cyan-300 underline" href="/atelier/enquetes">Enquêtes</Link></>}
        </section>
      </aside>
      </div>
  </div>;
}

export function RegularisationAction({ canRegulate, onOpen }: { canRegulate: boolean; onOpen: () => void }) {
  return canRegulate ? <Button size="sm" variant="outline" onClick={onOpen}>Régulariser</Button> : <span className="text-xs text-slate-500">Lecture seule</span>;
}

export function RegularisationForm({ canRegulate, canEstimate, correction, onChampChange, onValeurChange, onMotifChange, onSubmit }: {
  canRegulate: boolean; canEstimate: boolean; correction: Correction;
  onChampChange: (value: string) => void; onValeurChange: (value: string) => void; onMotifChange: (value: string) => void; onSubmit: () => void;
}) {
  if (!canRegulate) return null;
  return <div className="grid gap-2 md:grid-cols-[1fr_1fr_2fr_auto]">
    <Select aria-label="Champ à régulariser" value={correction.champ} onChange={(event) => onChampChange(event.target.value)}><option value="entreeAt">Heure d&apos;entrée</option><option value="sortieAt">Heure de sortie / clôture</option>{canEstimate && <option value="estimationCouranteMin">Estimation courante (min)</option>}</Select>
    <Input aria-label="Valeur corrigée" type={correction.champ.endsWith("At") ? "datetime-local" : "number"} min={correction.champ.endsWith("At") ? undefined : 1} value={correction.valeur} onChange={(event) => onValeurChange(event.target.value)} />
    <Input aria-label="Motif de correction" value={correction.motif} placeholder="Motif de correction obligatoire" onChange={(event) => onMotifChange(event.target.value)} />
    <Button disabled={correction.motif.trim().length < 3 || !correction.valeur} onClick={onSubmit}>Valider et auditer</Button>
  </div>;
}

function Kpi({ icon, label, value, tone, detail }: { icon: ReactNode; label: string; value: number | string; tone: string; detail?: string }) {
  const color: Record<string, string> = { blue: "text-blue-700 bg-blue-50", red: "text-red-700 bg-red-50", orange: "text-orange-700 bg-orange-50", purple: "text-violet-700 bg-violet-50" };
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center gap-3"><span className={`rounded-lg p-2 ${color[tone]}`}>{icon}</span><p className="text-sm font-semibold text-slate-600">{label}</p></div><p className="mt-3 text-3xl font-black text-slate-900">{value}</p>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}</article>;
}
