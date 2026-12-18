"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Check, Clock3, RefreshCw, Search, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AtelierRole } from "@/lib/auth/atelier-role";
import { calculerDureeProposee, GAMMES_MAN, gammeDepuisModele, operationsAutorisees, type GammeMan } from "@/lib/man-authorized-reference";
import { pointageColor } from "@/modules/sav/services/pointage-progress";
import { canManageNumeroOR } from "@/modules/sav/services/permissions";
import { numeroORValide } from "@/modules/sav/validators/or";
import { NumeroORChamp } from "./NumeroORChamp";
import { dureeAvecDerive } from "../services/historique-derive";

type Zone = { id: string; nom: string; type: "TRAVEE" | "POSTE" | "FOSSE"; traveeId: string | null; travee: { estActive: boolean; accepteAttele: boolean } | null; pointages: Pointage[]; rendezVousActuels: string[] };
type Camion = { id: string; immatriculation: string; vin: string | null; marque: string; modele: string; longueurType: "SOLO" | "ATTELE"; client: { raisonSociale: string } };
type RendezVous = {
  id: string; numeroTicket: string; numeroOR: string | null; statut: string; typeIntervention: string; descriptionPanne: string;
  tempsPrevuRdvMin: number; dateDebut: string; heureRestitutionPrevue: string | null;
  configurationArrivee: "SOLO" | "ATTELE";
  camion: Camion;
};
type Pointage = {
  id: string; rendezVousId: string | null; camionId: string; zoneId: string;
  typeIntervention: string; estimationInitialeMin: number; estimationCouranteMin: number;
  entreeAt: string; statut: string; tempsPrevuRdvMin: number | null;
  ecartPlanificationMin: number | null;
  rendezVous: { id: string; numeroTicket: string; numeroOR: string | null; tempsPrevuRdvMin: number; heureRestitutionPrevue: string | null; dateFin: string; statut: string } | null;
  camion: Camion; zone: { id: string; nom: string; type: string };
};
type Snapshot = { zones: Zone[]; pointages: Pointage[]; rendezVous: RendezVous[]; camions: Camion[]; seuilVerificationHeures: number; deriveHistorique?: Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>> };
type EntryForm = { zoneId: string; estimate: string; gamme: GammeMan | ""; operations: string[] };

export function PointageActions({ canEdit, canEstimate, canMove = true, busy, onSortir, onReviser, onDeplacer }: {
  canEdit: boolean; canEstimate: boolean; busy: boolean;
  canMove?: boolean;
  onSortir: () => void; onReviser: () => void; onDeplacer: () => void;
}) {
  if (!canEdit) return null;
  return <div className="mt-3 grid gap-2 sm:grid-cols-3">
    <Button className="h-12 text-base font-bold" variant="destructive" disabled={busy} onClick={onSortir}><Check className="h-5 w-5" /> Pointer sortie</Button>
    {canEstimate && <Button className="h-12 text-base font-bold" variant="outline" onClick={onReviser}>Réviser estimation</Button>}
    {canEstimate && <Button className="h-12 text-base font-bold" variant="outline" disabled={!canMove} onClick={onDeplacer}><ArrowRightLeft className="h-4 w-4" /> Déplacer de zone</Button>}
  </div>;
}

const zoneLabels = { TRAVEE: "Au sol", POSTE: "Au sol", FOSSE: "Fosse" };
const fmt = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;

function activeMinutes(start: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(start).getTime()) / 60_000));
}

function localDateTime(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function PointageClient({
  userRole,
  canEdit,
  canEstimate,
  canRegulate,
  canConfigure,
}: {
  userRole: AtelierRole;
  canEdit: boolean;
  canEstimate: boolean;
  canRegulate: boolean;
  canConfigure: boolean;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [loadedSearch, setLoadedSearch] = useState<string | null>(null);
  const [failedSearch, setFailedSearch] = useState<string | null>(null);
  const requestId = useRef(0);
  const [forms, setForms] = useState<Record<string, EntryForm>>({});
  const [revision, setRevision] = useState<Record<string, { estimate: string; motif: string }>>({});
  const [correction, setCorrection] = useState<Record<string, { champ: string; valeur: string; motif: string }>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [calculRdvId, setCalculRdvId] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      const response = await fetch(`/api/sav/pointage${search ? `?${params}` : ""}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Chargement impossible.");
      if (currentRequest !== requestId.current) return;
      setSnapshot(data);
      setLoadedSearch(search);
      setFailedSearch(null);
    } catch (caught) {
      if (currentRequest === requestId.current) {
        setFailedSearch(search);
        setError(caught instanceof Error ? caught.message : "Chargement impossible.");
      }
    }
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    void load();
    const refresh = window.setInterval(() => void load(), 20_000);
    const tick = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => { requestId.current++; window.clearInterval(refresh); window.clearInterval(tick); };
  }, [load]);

  const active = snapshot?.pointages ?? [];
  const activeByTruck = useMemo(() => new Map(active.map((entry) => [entry.camionId, entry])), [active]);
  const filteredRdv = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    return (snapshot?.rendezVous ?? []).filter((rdv) =>
      `${rdv.camion.immatriculation} ${rdv.camion.vin ?? ""} ${rdv.numeroTicket} ${rdv.camion.client.raisonSociale}`
        .toLocaleLowerCase("fr").includes(normalized)
    );
  }, [query, snapshot]);
  const filteredCamions = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    if (!normalized || loadedSearch !== query.trim()) return [];
    const trucksWithDossiers = new Set((snapshot?.rendezVous ?? []).map((rdv) => rdv.camion.id));
    return (snapshot?.camions ?? []).filter((camion) =>
      !trucksWithDossiers.has(camion.id) &&
      `${camion.immatriculation} ${camion.vin ?? ""} ${camion.client.raisonSociale}`
        .toLocaleLowerCase("fr").includes(normalized)
    );
  }, [loadedSearch, query, snapshot]);

  function isZoneUnavailable(zone: Zone, rendezVousId?: string | null, camionId?: string) {
    return zone.pointages.some((pointage) =>
      pointage.camionId !== camionId || pointage.zoneId === zone.id ||
      Boolean(pointage.rendezVousId && pointage.rendezVousId !== rendezVousId)
    ) || zone.rendezVousActuels.some((id) => id !== rendezVousId && id !== `camion:${camionId}`);
  }

  function isZoneCompatible(zone: Zone, attele: boolean) {
    return !zone.traveeId || Boolean(zone.travee?.estActive && (!attele || zone.travee.accepteAttele));
  }

  function defaultForm(id: string, rendezVousId?: string | null, camionId?: string): EntryForm {
    const existing = forms[id];
    if (existing) return existing;
    const rdv = snapshot?.rendezVous.find((item) => item.id === rendezVousId);
    const attele = (rdv?.configurationArrivee ?? activeByTruck.get(camionId ?? "")?.camion.longueurType) === "ATTELE";
    return { zoneId: snapshot?.zones.find((zone) => !isZoneUnavailable(zone, rendezVousId, camionId) && isZoneCompatible(zone, attele))?.id ?? "", estimate: "", gamme: "", operations: [] };
  }

  async function send(payload: Record<string, unknown>) {
    if (!canEdit) {
      setError("Votre rôle ne permet pas de modifier un pointage.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/sav/pointage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.status === 409) await load();
      if (!response.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      setSuccess("Pointage enregistré.");
      setExpanded(null);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  function enter(rendezVousId: string | undefined, camionId: string, typeIntervention: string, form: EntryForm) {
    const dossier = snapshot?.rendezVous.find((item) => item.id === rendezVousId);
    if (!dossier || !numeroORValide(dossier.numeroOR)) {
      setError("Un dossier avec numéro OR enregistré est obligatoire avant l'entrée en zone.");
      return;
    }
    const zone = snapshot?.zones.find((item) => item.id === form.zoneId);
    if (!zone || isZoneUnavailable(zone, rendezVousId, camionId) || !isZoneCompatible(zone, dossier.configurationArrivee === "ATTELE") || Number(form.estimate) < 1) {
      setError("Choisissez un emplacement libre compatible et une estimation valide.");
      return;
    }
    const previous = activeByTruck.get(camionId);
    const motifSortie = previous ? window.prompt("Motif de clôture du pointage précédent (3 caractères minimum) :") : null;
    if (previous && motifSortie === null) return;
    if (previous && (motifSortie?.trim().length ?? 0) < 3) {
      setError("Un motif de clôture d'au moins 3 caractères est requis.");
      return;
    }
    void send({
      action: "ENTRER", ...(rendezVousId ? { rendezVousId } : { camionId, typeIntervention }),
      zoneId: form.zoneId, estimationMin: Number(form.estimate),
      ...(form.gamme ? { gammeMan: form.gamme } : {}),
      ...(form.operations.length ? { codesOperations: form.operations } : {}),
      ...(previous ? { transitionPointageId: previous.id, motifSortie: motifSortie?.trim() } : {}),
    });
  }

  function sortir(pointageId: string) {
    const motif = window.prompt("Motif de sortie (3 caractères minimum) :");
    if (motif === null) return;
    if (motif.trim().length < 3) {
      setError("Un motif de sortie d'au moins 3 caractères est requis.");
      return;
    }
    void send({ action: "SORTIR", pointageId, clotureFinale: true, motif: motif.trim() });
  }

  function sendRevision(entry: Pointage) {
    const fields = revision[entry.id] ?? { estimate: String(entry.estimationCouranteMin), motif: "" };
    void send({ action: "REVISER", pointageId: entry.id, estimationMin: Number(fields.estimate), motif: fields.motif });
  }

  function sendCorrection(entry: Pointage) {
    if (!canRegulate) return;
    const fields = correction[entry.id];
    if (!fields) return;
    const value = fields.champ.endsWith("At") ? new Date(fields.valeur).toISOString() : fields.valeur;
    void send({ action: "CORRIGER", pointageId: entry.id, champ: fields.champ, nouvelleValeur: value, motif: fields.motif });
  }

  const calculRdv = snapshot?.rendezVous.find((rdv) => rdv.id === calculRdvId);
  const calculKey = calculRdv ? `rdv-${calculRdv.id}` : "";
  const calculForm = calculRdv ? defaultForm(calculKey, calculRdv.id, calculRdv.camion.id) : null;
  const gammeModele = calculRdv ? gammeDepuisModele(calculRdv.camion.modele) : null;
  const gammeCalcul = gammeModele ?? (calculForm?.gamme || null);
  const atteleCalcul = calculRdv?.configurationArrivee === "ATTELE";
  const proposition = calculForm ? calculerDureeProposee({ codesOperations: calculForm.operations, gamme: gammeCalcul, estAttele: atteleCalcul }) : null;
  const historique = gammeCalcul ? snapshot?.deriveHistorique?.[gammeCalcul] : undefined;
  const dureeRecommandee = proposition?.dureeMinutes == null ? null : dureeAvecDerive(proposition.dureeMinutes, historique?.mediane ?? null);
  const zonesLibres = calculRdv ? (snapshot?.zones ?? []).filter((zone) =>
    !isZoneUnavailable(zone, calculRdv.id, calculRdv.camion.id) &&
    isZoneCompatible(zone, atteleCalcul)
  ) : [];

  return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Entrée · déplacement · sortie</p><h2 className="text-xl font-black text-[#1e3a5f]">Pointage rapide atelier</h2></div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-slate-600">Ouvertes depuis plus de {snapshot?.seuilVerificationHeures ?? 12} h : à vérifier automatiquement</p>
            <Button variant="outline" size="sm" aria-label="Actualiser" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button>
          </div>
        </div>

        {!canEdit && <p role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Mode lecture seule pour le rôle {userRole}. Les pointages, révisions et sorties ne peuvent pas être modifiés.</p>}
        {canEdit && !canEstimate && <p role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Les estimations sont saisies par le chef d&apos;atelier. Vous pouvez clôturer ou régulariser les pointages.</p>}
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 font-medium text-red-800">{error}</div>}
        {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 font-medium text-green-800">{success}</div>}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
        <section className="grid gap-3 sm:grid-cols-2">
          {(["POSTE", "FOSSE"] as const).map((type) => {
            const zones = snapshot?.zones.filter((zone) => type === "POSTE" ? zone.type !== "FOSSE" : zone.type === "FOSSE") ?? [];
            return <div key={type} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-800"><Wrench className="h-4 w-4 text-[#1e3a5f]" />{zoneLabels[type]}</h2>
              <div className="grid grid-cols-2 gap-2">
                {zones.map((zone) => {
                  const occupant = zone.pointages[0];
                  const elapsed = occupant ? activeMinutes(occupant.entreeAt, now) : 0;
                  const color = occupant ? pointageColor(elapsed, occupant.estimationCouranteMin) : zone.rendezVousActuels.length ? "reserved" : "free";
                  return <div key={zone.id} className={`rounded-lg border p-3 ${color === "free" ? "border-green-200 bg-green-50" : color === "reserved" ? "border-amber-300 bg-amber-50" : color === "red" ? "border-red-300 bg-red-50" : color === "orange" ? "border-orange-300 bg-orange-50" : "border-emerald-300 bg-emerald-50"}`}>
                    <p className="font-bold">{zone.nom}</p>
                    {occupant ? <><p className="mt-1 text-xs">{occupant.camion.immatriculation}</p><p className="font-mono text-lg font-bold">{fmt(elapsed)}</p></> : zone.rendezVousActuels.length ? <p className="text-sm font-semibold text-amber-800">Affectée à un dossier</p> : <p className="text-sm font-semibold text-green-800">Libre</p>}
                  </div>;
                })}
                {zones.length === 0 && <p className="col-span-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Aucune zone configurée.</p>}
              </div>
            </div>;
          })}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold text-slate-900">Dossiers et camions</h2><p className="text-xs text-slate-500">Recherchez un dossier ou un camion enregistré. Le lecteur QR agit comme un clavier.</p></div>
            <div className="relative min-w-[240px] flex-1 sm:max-w-sm"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ticket, immatriculation, VIN, société…" className="pl-9" /></div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {[
              ...filteredRdv.map((rdv) => ({ key: `rdv-${rdv.id}`, camion: rdv.camion, rdv })),
              ...filteredCamions.map((camion) => ({ key: `camion-${camion.id}`, camion, rdv: null })),
            ].map(({ key, camion, rdv }) => {
              const previous = activeByTruck.get(camion.id);
              const form = defaultForm(key, rdv?.id, camion.id);
              const selectedZone = snapshot?.zones.find((zone) => zone.id === form.zoneId);
              const typeIntervention = rdv?.typeIntervention ?? previous?.typeIntervention ?? "URGENCE";
              const differentDossier = Boolean(previous?.rendezVousId && previous.rendezVousId !== rdv?.id);
              const attele = (rdv?.configurationArrivee ?? camion.longueurType) === "ATTELE";
              return <article key={key} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h3 className="text-lg font-extrabold text-[#1e3a5f]">{camion.immatriculation}</h3><p className="text-sm text-slate-600">{camion.marque} {camion.modele} · {camion.client.raisonSociale}</p><p className="text-xs text-slate-500">{rdv ? `${rdv.numeroTicket} · ${rdv.typeIntervention} · RDV ${rdv.tempsPrevuRdvMin} min` : "Sans dossier pointable"}</p></div>
                  {rdv && <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{rdv.statut}</span>}
                </div>
                {rdv?.descriptionPanne && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{rdv.descriptionPanne}</p>}
                <div className="mt-3">
                  {rdv ? <NumeroORChamp rdvId={rdv.id} numeroOR={rdv.numeroOR} canEdit={canManageNumeroOR(userRole)} onSaved={() => void load()} />
                    : <p className="text-sm font-semibold text-red-700">OR manquant : créez d&apos;abord un dossier d&apos;urgence depuis le planning.</p>}
                </div>
                <p className="mt-2 text-xs font-semibold text-slate-700">{camion.modele} · {attele ? "Attelé" : "Solo"}{camion.vin?.trim().toUpperCase().startsWith("WMA") ? " · Constructeur MAN détecté (à confirmer)" : ""}</p>
                {canEstimate && <>{rdv && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setCalculRdvId(rdv.id)}>Calculer la durée</Button>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Select aria-label="Zone d'entrée" value={form.zoneId} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [key]: { ...form, zoneId: event.target.value } }))}>
                    <option value="">Zone…</option>{snapshot?.zones.map((zone) => <option key={zone.id} value={zone.id} disabled={isZoneUnavailable(zone, rdv?.id, camion.id) || !isZoneCompatible(zone, attele)}>{zoneLabels[zone.type]} · {zone.nom}{isZoneUnavailable(zone, rdv?.id, camion.id) ? " · Occupée" : !isZoneCompatible(zone, attele) ? " · Incompatible" : ""}</option>)}
                  </Select>
                  <Input aria-label="Estimation initiale en minutes" placeholder="Estimation en minutes" type="number" min={1} max={1440} value={form.estimate} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [key]: { ...form, estimate: event.target.value } }))} />
                </div>
                {differentDossier && <p className="mt-2 text-sm text-amber-800">Terminez le pointage de l&apos;autre dossier avant de pointer celui-ci.</p>}
                <Button type="button" disabled={!canEstimate || busy || !numeroORValide(rdv?.numeroOR) || !form.estimate || differentDossier || !selectedZone || isZoneUnavailable(selectedZone, rdv?.id, camion.id) || !isZoneCompatible(selectedZone, attele)} onClick={() => enter(rdv?.id, camion.id, typeIntervention, form)} className="mt-2 h-12 w-full text-base font-bold">
                  {previous ? <><ArrowRightLeft className="h-5 w-5" /> Clôturer {previous.zone.nom} et entrer ici</> : <><Clock3 className="h-5 w-5" /> Saisir estimation &amp; entrer</>}
                </Button></>}
              </article>;
            })}
            {query.trim() && loadedSearch !== query.trim() && failedSearch !== query.trim() && <p role="status" className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">Recherche des camions…</p>}
            {filteredRdv.length === 0 && filteredCamions.length === 0 && (!query.trim() || loadedSearch === query.trim()) && <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">{query.trim() ? "Aucun dossier ou camion ne correspond à la recherche." : "Aucun dossier pointable. Recherchez un camion enregistré."}</p>}
          </div>
          {query.trim() && loadedSearch === query.trim() && snapshot?.camions.length === 80 && <p className="mt-2 text-xs text-slate-500">Les 80 derniers camions correspondants sont affichés. Précisez la recherche si nécessaire.</p>}
        </section>

        <section className="space-y-3">
          <div className="flex items-end justify-between"><div><h2 className="text-lg font-bold text-slate-900">Camions en zone ({active.length})</h2><p className="text-xs text-slate-500">Chronomètres actualisés chaque seconde · rafraîchissement du statut toutes les 20 s</p></div></div>
          {active.map((entry) => {
            const elapsed = activeMinutes(entry.entreeAt, now);
            const color = pointageColor(elapsed, entry.estimationCouranteMin);
            const ratio = Math.min(100, Math.round((elapsed / entry.estimationCouranteMin) * 100));
            const edit = revision[entry.id] ?? { estimate: String(entry.estimationCouranteMin), motif: "" };
            const audit = correction[entry.id] ?? { champ: "entreeAt", valeur: localDateTime(entry.entreeAt), motif: "" };
            const attele = (snapshot?.rendezVous.find((rdv) => rdv.id === entry.rendezVousId)?.configurationArrivee ?? entry.camion.longueurType) === "ATTELE";
            return <article key={entry.id} className={`rounded-xl border bg-white p-4 shadow-sm ${color === "red" ? "border-red-300" : color === "orange" ? "border-orange-300" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="text-xl font-black text-[#1e3a5f]">{entry.camion.immatriculation} <span className="text-sm font-normal text-slate-500">{entry.camion.client.raisonSociale}</span></h3><p className="text-sm text-slate-700">{zoneLabels[entry.zone.type as keyof typeof zoneLabels]} · {entry.zone.nom} · Estimation {entry.estimationCouranteMin} min {entry.tempsPrevuRdvMin ? `· RDV ${entry.tempsPrevuRdvMin} min · Écart planif. ${entry.ecartPlanificationMin !== null && entry.ecartPlanificationMin > 0 ? "+" : ""}${entry.ecartPlanificationMin ?? 0} min` : "· Urgence"}</p><p className="text-xs text-slate-500">{entry.rendezVous?.numeroTicket ?? "Sans rendez-vous"} · Depuis {new Date(entry.entreeAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}{entry.statut === "A_VERIFIER" ? " · À VÉRIFIER" : ""}</p></div>
                <div className="min-w-[140px] text-right"><p className={`font-mono text-3xl font-black ${color === "red" ? "text-red-700" : color === "orange" ? "text-orange-700" : "text-green-700"}`}>{fmt(elapsed)}</p><p className="text-xs text-slate-500">réel / estimé</p></div>
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={ratio} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full transition-all ${color === "red" ? "bg-red-600" : color === "orange" ? "bg-orange-500" : "bg-green-600"}`} style={{ width: `${ratio}%` }} /></div>
              <p className={`mt-2 text-xs font-bold ${numeroORValide(entry.rendezVous?.numeroOR) ? "text-green-700" : "text-red-700"}`}>
                {numeroORValide(entry.rendezVous?.numeroOR) ? "OR validé" : "OR manquant : renseignez le dossier avant tout déplacement."}
              </p>
              <PointageActions canEdit={canEdit} canEstimate={canEstimate} canMove={numeroORValide(entry.rendezVous?.numeroOR)} busy={busy}
                onSortir={() => sortir(entry.id)}
                onReviser={() => setExpanded(expanded === `revision-${entry.id}` ? null : `revision-${entry.id}`)}
                onDeplacer={() => {
                  const key = `move-${entry.id}`;
                  if (expanded !== key) {
                    const form = defaultForm(key, entry.rendezVousId, entry.camionId);
                    if (form.zoneId === entry.zoneId || !snapshot?.zones.some((zone) => zone.id === form.zoneId && !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) && isZoneCompatible(zone, attele))) form.zoneId = snapshot?.zones.find((zone) => !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) && isZoneCompatible(zone, attele))?.id ?? "";
                    setForms((values) => ({ ...values, [key]: form }));
                  }
                  setExpanded(expanded === key ? null : key);
                }} />
              {expanded === `revision-${entry.id}` && <div className="mt-3 grid gap-2 rounded-lg bg-blue-50 p-3 sm:grid-cols-[1fr_2fr_auto]">
                <Input type="number" min={1} max={1440} value={edit.estimate} disabled={!canEstimate} aria-label="Nouvelle estimation" onChange={(event) => setRevision((value) => ({ ...value, [entry.id]: { ...edit, estimate: event.target.value } }))} />
                <Input value={edit.motif} disabled={!canEstimate} placeholder="Motif de la révision obligatoire" onChange={(event) => setRevision((value) => ({ ...value, [entry.id]: { ...edit, motif: event.target.value } }))} />
                <Button disabled={!canEstimate || busy || edit.motif.trim().length < 3} onClick={() => sendRevision(entry)}>Valider</Button>
              </div>}
              {expanded === `move-${entry.id}` && <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Select aria-label="Nouvelle zone" value={defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).zoneId} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [`move-${entry.id}`]: { ...defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId), zoneId: event.target.value } }))}>
                  <option value="">Zone…</option>{snapshot?.zones.filter((zone) => zone.id !== entry.zoneId).map((zone) => <option key={zone.id} value={zone.id} disabled={isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) || !isZoneCompatible(zone, attele)}>{zoneLabels[zone.type]} · {zone.nom}{isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) ? " · Occupée" : !isZoneCompatible(zone, attele) ? " · Incompatible" : ""}</option>)}
                </Select>
                <Input type="number" min={1} max={1440} placeholder="Estimation en minutes" aria-label="Nouvelle estimation" value={defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).estimate} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [`move-${entry.id}`]: { ...defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId), estimate: event.target.value } }))} />
                <Button disabled={!canEstimate || busy || !numeroORValide(entry.rendezVous?.numeroOR) || !defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).estimate || !snapshot?.zones.some((zone) => zone.id === defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).zoneId && !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) && isZoneCompatible(zone, attele))} onClick={() => {
                  const form = defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId);
                  enter(entry.rendezVousId ?? undefined, entry.camionId, entry.typeIntervention, form);
                }}>Clôturer et entrer <ArrowRightLeft className="h-4 w-4" /></Button>
              </div>}
              {canRegulate ? <details className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <summary className="cursor-pointer text-sm font-bold text-amber-900">Régularisation responsable · audit requis</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
                  <Select value={audit.champ} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, champ: event.target.value, valeur: event.target.value === "estimationCouranteMin" ? String(entry.estimationCouranteMin) : event.target.value === "sortieAt" ? localDateTime(new Date(now - 60_000).toISOString()) : localDateTime(entry.entreeAt) } }))}><option value="entreeAt">Heure d&apos;entrée</option><option value="sortieAt">Heure de sortie / clôturer</option>{canEstimate && <option value="estimationCouranteMin">Estimation courante (min)</option>}</Select>
                  {audit.champ === "estimationCouranteMin" ? <Input type="number" min={1} max={1440} value={audit.valeur} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, valeur: event.target.value } }))} /> : <Input type="datetime-local" value={audit.valeur} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, valeur: event.target.value } }))} />}
                  <Input value={audit.motif} placeholder="Motif obligatoire, conservé dans l'audit" onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, motif: event.target.value } }))} />
                  <Button variant="orange" disabled={busy || audit.motif.trim().length < 3 || !audit.valeur} onClick={() => sendCorrection(entry)}>Corriger</Button>
                </div>
              </details> : <p className="mt-3 text-xs text-slate-500">Régularisation manuelle réservée au Chef d’atelier et au Directeur SAV.</p>}
            </article>;
          })}
          {active.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Aucun camion actuellement en zone.</div>}
        </section>
        </div>
        <aside aria-label="Suggestions automatiques et allocation" className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
          <header><h2 className="text-sm font-extrabold uppercase tracking-wide">Suggestions automatiques &amp; allocation</h2><p className="mt-1 text-xs text-cyan-300">Calcul déterministe · Historique &amp; Capacité atelier</p></header>
          {canEstimate && <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-800 p-3">
            <h3 className="text-sm font-bold">Calcul de durée (Référentiel MAN)</h3>
            <Select aria-label="Dossier pour le calcul de durée" value={calculRdvId} onChange={(event) => setCalculRdvId(event.target.value)}><option value="">Choisir un dossier…</option>{(snapshot?.rendezVous ?? []).map((rdv) => <option key={rdv.id} value={rdv.id}>{rdv.numeroTicket} · {rdv.camion.immatriculation}</option>)}</Select>
            {calculRdv && calculForm && <>
              <label className="block text-xs font-semibold">Gamme MAN {gammeModele ? "(modèle enregistré)" : "(à confirmer)"}
                <Select aria-label="Gamme MAN" value={gammeCalcul ?? ""} disabled={Boolean(gammeModele)} onChange={(event) => {
                  const gamme = GAMMES_MAN.find((item) => item === event.target.value) ?? "";
                  setForms((values) => ({ ...values, [calculKey]: { ...calculForm, gamme, operations: [] } }));
                }}><option value="">Non précisée</option>{GAMMES_MAN.map((item) => <option key={item} value={item}>{item}</option>)}</Select>
              </label>
              <fieldset className="space-y-2"><legend className="mb-2 text-xs font-bold">Opérations autorisées</legend>
                <div className="max-h-48 space-y-2 overflow-y-auto">{operationsAutorisees(gammeCalcul).map((operation) => <label key={operation.codeOperation} className="flex items-start gap-2 text-xs text-slate-200">
                  <input type="checkbox" checked={calculForm.operations.includes(operation.codeOperation)} onChange={(event) => setForms((values) => ({ ...values, [calculKey]: { ...calculForm, operations: event.target.checked ? [...calculForm.operations, operation.codeOperation] : calculForm.operations.filter((code) => code !== operation.codeOperation) } }))} />
                  <span>{operation.codeOperation} · {operation.libelle} · {operation.dureeMinutes} min{atteleCalcul && operation.majorationAttelageMinutes ? ` · attelé +${operation.majorationAttelageMinutes} min` : ""}</span>
                </label>)}</div>
              </fieldset>
              <p className="text-xs">Dérive historique 30 j : {historique?.mediane != null ? `${historique.mediane} min (${historique.dossiers} dossiers)` : "Données insuffisantes"}</p>
              {proposition?.dureeMinutes != null && dureeRecommandee != null && <>
                <p className="text-xs">Référentiel et attelage : {proposition.dureeMinutes} min · durée recommandée : <strong>{dureeRecommandee} min</strong>{historique?.mediane == null ? " (sans dérive)" : " (dérive incluse)"}</p>
                {dureeRecommandee > 1440 && <p className="text-xs text-red-300">Limite de 1 440 minutes dépassée : ajustez l’estimation.</p>}
                <Button type="button" size="sm" disabled={dureeRecommandee > 1440} onClick={() => setForms((values) => ({ ...values, [calculKey]: { ...calculForm, estimate: String(dureeRecommandee) } }))}>Appliquer à la saisie</Button>
                <p className="text-xs text-slate-400">Vous pouvez ajuster la valeur sur le dossier avant de confirmer l’entrée.</p>
              </>}
            </>}
          </section>}
          {canEstimate && <section className="rounded-lg border border-slate-700 bg-slate-800 p-3"><h3 className="text-sm font-bold">Résolution conflit</h3>
            {!calculRdv ? <p className="mt-2 text-xs text-slate-300">Sélectionnez un dossier pour voir les emplacements compatibles.</p> : zonesLibres.length
              ? <><p className="mt-2 text-xs text-emerald-300">Emplacements disponibles à cet instant :</p><ul className="mt-1 text-xs">{zonesLibres.map((zone) => <li key={zone.id}>{zoneLabels[zone.type]} · {zone.nom}</li>)}</ul></>
              : <p className="mt-2 text-xs text-amber-300">Aucun emplacement libre compatible. Envisagez un report au prochain jour ouvré hors dimanche, après vérification.</p>}
            <p className="mt-2 text-xs text-slate-400">Proposition non réservée ; conflits revérifiés à la validation.</p>
          </section>}
          <section className="rounded-lg border border-slate-700 bg-slate-800 p-3"><h3 className="text-sm font-bold">Ressources &amp; Règles</h3><p className="mt-2 text-xs">Jours ouvrés : LUN–SAM (hors dimanche)</p><p className="mt-2 text-xs">Seuil d’alerte : {snapshot?.seuilVerificationHeures ?? "…"} h (1–72 h)</p><p className="mt-2 text-xs">Capacité atelier : {snapshot?.zones.length ?? 0} zones actives</p></section>
        </aside>
        </div>

        <p className="flex items-center justify-center gap-2 text-xs text-slate-500"><Clock3 className="h-3.5 w-3.5" /> Données issues du pointage déclaratif SAV MAN. {canRegulate && <Link className="font-semibold text-blue-700" href="/sav/directeur">Voir le cockpit <ArrowRightLeft className="inline h-3 w-3" /></Link>}</p>
      </div>
  );
}
