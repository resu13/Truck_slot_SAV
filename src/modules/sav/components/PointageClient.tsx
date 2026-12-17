"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightLeft, Check, Clock3, RefreshCw, Search, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AtelierRole } from "@/lib/auth/atelier-role";
import { calculerDureeProposee, GAMMES_MAN, gammeDepuisModele, operationsAutorisees, type GammeMan } from "@/lib/man-authorized-reference";
import { pointageColor } from "@/modules/sav/services/pointage-progress";

type Zone = { id: string; nom: string; type: "TRAVEE" | "POSTE" | "FOSSE"; pointages: Pointage[]; rendezVousActuels: string[] };
type Camion = { id: string; immatriculation: string; vin: string | null; marque: string; modele: string; longueurType: "SOLO" | "ATTELE"; client: { raisonSociale: string } };
type RendezVous = {
  id: string; numeroTicket: string; statut: string; typeIntervention: string; descriptionPanne: string;
  tempsPrevuRdvMin: number; dateDebut: string; heureRestitutionPrevue: string | null;
  configurationArrivee: "SOLO" | "ATTELE";
  camion: Camion;
};
type Pointage = {
  id: string; rendezVousId: string | null; camionId: string; zoneId: string;
  typeIntervention: string; estimationInitialeMin: number; estimationCouranteMin: number;
  entreeAt: string; statut: string; tempsPrevuRdvMin: number | null;
  ecartPlanificationMin: number | null;
  rendezVous: { id: string; numeroTicket: string; tempsPrevuRdvMin: number; heureRestitutionPrevue: string | null; dateFin: string; statut: string } | null;
  camion: Camion; zone: { id: string; nom: string; type: string };
};
type Snapshot = { zones: Zone[]; pointages: Pointage[]; rendezVous: RendezVous[]; camions: Camion[]; seuilVerificationHeures: number };
type EntryForm = { zoneId: string; estimate: string; gamme: GammeMan | ""; operations: string[] };

const zoneLabels = { TRAVEE: "Travée", POSTE: "Poste", FOSSE: "Fosse" };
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
  const [interventionTypes, setInterventionTypes] = useState<Record<string, string>>({});
  const [revision, setRevision] = useState<Record<string, { estimate: string; motif: string }>>({});
  const [correction, setCorrection] = useState<Record<string, { champ: string; valeur: string; motif: string }>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [zoneNom, setZoneNom] = useState("");
  const [zoneType, setZoneType] = useState<"POSTE" | "FOSSE">("POSTE");
  const [seuilVerification, setSeuilVerification] = useState("12");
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
      setSeuilVerification(String(data.seuilVerificationHeures));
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

  function defaultForm(id: string, rendezVousId?: string | null, camionId?: string): EntryForm {
    const existing = forms[id];
    if (existing) return existing;
    return { zoneId: snapshot?.zones.find((zone) => !isZoneUnavailable(zone, rendezVousId, camionId))?.id ?? "", estimate: "", gamme: "", operations: [] };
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
    const zone = snapshot?.zones.find((item) => item.id === form.zoneId);
    if (!zone || isZoneUnavailable(zone, rendezVousId, camionId) || Number(form.estimate) < 1) {
      setError("Choisissez un emplacement libre et une estimation valide.");
      return;
    }
    const previous = activeByTruck.get(camionId);
    void send({
      action: "ENTRER", ...(rendezVousId ? { rendezVousId } : { camionId, typeIntervention }),
      zoneId: form.zoneId, estimationMin: Number(form.estimate),
      ...(form.gamme ? { gammeMan: form.gamme } : {}),
      ...(form.operations.length ? { codesOperations: form.operations } : {}),
      ...(previous ? { transitionPointageId: previous.id } : {}),
    });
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

  async function createZone() {
    setError(null);
    try {
      const response = await fetch("/api/sav/pointage/zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nom: zoneNom, type: zoneType }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Création impossible.");
      setZoneNom("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    }
  }

  async function saveThreshold() {
    if (!canConfigure) return;
    setError(null);
    try {
      const response = await fetch("/api/sav/pointage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seuilVerificationHeures: Number(seuilVerification) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Mise à jour impossible.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour impossible.");
    }
  }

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

        <section className="grid gap-3 sm:grid-cols-3">
          {(["TRAVEE", "POSTE", "FOSSE"] as const).map((type) => {
            const zones = snapshot?.zones.filter((zone) => zone.type === type) ?? [];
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
              const typeIntervention = rdv?.typeIntervention ?? interventionTypes[camion.id] ?? previous?.typeIntervention ?? "URGENCE";
              const differentDossier = Boolean(previous?.rendezVousId && previous.rendezVousId !== rdv?.id);
              const gammeModele = gammeDepuisModele(camion.modele);
              const gamme = gammeModele ?? (form.gamme || null);
              const attele = (rdv?.configurationArrivee ?? camion.longueurType) === "ATTELE";
              const operations = operationsAutorisees(gamme);
              const proposition = calculerDureeProposee({ codesOperations: form.operations, gamme, estAttele: attele });
              return <article key={key} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h3 className="text-lg font-extrabold text-[#1e3a5f]">{camion.immatriculation}</h3><p className="text-sm text-slate-600">{camion.marque} {camion.modele} · {camion.client.raisonSociale}</p><p className="text-xs text-slate-500">{rdv ? `${rdv.numeroTicket} · ${rdv.typeIntervention} · RDV ${rdv.tempsPrevuRdvMin} min` : "Sans dossier pointable"}</p></div>
                  {rdv && <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{rdv.statut}</span>}
                </div>
                {rdv?.descriptionPanne && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{rdv.descriptionPanne}</p>}
                <p className="mt-2 text-xs font-semibold text-slate-700">{camion.modele} · {attele ? "Attelé" : "Solo"}{camion.vin?.trim().toUpperCase().startsWith("WMA") ? " · Constructeur MAN détecté (à confirmer)" : ""}</p>
                <label className="mt-2 block text-xs font-semibold text-slate-700">
                  Gamme MAN {gammeModele ? "(issue du modèle enregistré)" : "(facultative, à confirmer)"}
                  <Select aria-label="Gamme MAN" value={gamme ?? ""} disabled={!canEstimate || Boolean(gammeModele)} onChange={(event) => {
                    const selected = GAMMES_MAN.find((item) => item === event.target.value) ?? "";
                    setForms((values) => ({ ...values, [key]: { ...form, gamme: selected, operations: [] } }));
                  }}>
                    <option value="">Non précisée</option>{GAMMES_MAN.map((item) => <option key={item} value={item}>{item}</option>)}
                  </Select>
                </label>
                <fieldset className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3" disabled={!canEstimate}>
                  <legend className="px-1 text-xs font-bold text-slate-700">Opérations du référentiel atelier · proposition</legend>
                  <div className="max-h-40 space-y-2 overflow-y-auto">
                    {operations.map((operation) => <label key={operation.codeOperation} className="flex items-start gap-2 text-xs text-slate-700">
                      <input type="checkbox" checked={form.operations.includes(operation.codeOperation)} onChange={(event) => setForms((values) => ({
                        ...values, [key]: { ...form, operations: event.target.checked
                          ? [...form.operations, operation.codeOperation]
                          : form.operations.filter((code) => code !== operation.codeOperation) },
                      }))} />
                      <span>{operation.codeOperation} · {operation.libelle} · {operation.dureeMinutes} min ({fmt(operation.dureeMinutes)}){operation.majorationAttelageMinutes > 0 ? ` · Attelé +${operation.majorationAttelageMinutes} min` : ""}</span>
                    </label>)}
                    {operations.length === 0 && <p className="text-xs text-slate-500">Aucune opération autorisée pour cette gamme.</p>}
                  </div>
                  {proposition.dureeMinutes !== null && <>
                    <p className="text-xs text-slate-700">Proposition : {proposition.dureeMinutes} min · {proposition.operationsRetenues.map((operation) => operation.codeOperation).join(", ")}{attele ? " · majorations attelé incluses" : ""}</p>
                    {proposition.dureeMinutes > 1440 && <p className="text-xs text-red-700">La proposition dépasse la limite de 1 440 minutes. Saisissez une estimation adaptée.</p>}
                    <Button type="button" variant="outline" size="sm" disabled={proposition.dureeMinutes > 1440} onClick={() => setForms((values) => ({ ...values, [key]: { ...form, estimate: String(proposition.dureeMinutes) } }))}>Appliquer l&apos;estimation proposée ({proposition.dureeMinutes} min)</Button>
                  </>}
                </fieldset>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Select aria-label="Zone d'entrée" value={form.zoneId} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [key]: { ...form, zoneId: event.target.value } }))}>
                    <option value="">Zone…</option>{snapshot?.zones.map((zone) => <option key={zone.id} value={zone.id} disabled={isZoneUnavailable(zone, rdv?.id, camion.id)}>{zoneLabels[zone.type]} · {zone.nom}{isZoneUnavailable(zone, rdv?.id, camion.id) ? " · Occupée" : ""}</option>)}
                  </Select>
                  <Input aria-label="Estimation initiale en minutes" placeholder="Estimation en minutes" type="number" min={1} max={1440} value={form.estimate} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [key]: { ...form, estimate: event.target.value } }))} />
                </div>
                {!rdv && <Select className="mt-2" value={typeIntervention} disabled={!canEstimate} onChange={(event) => setInterventionTypes((values) => ({ ...values, [camion.id]: event.target.value }))} aria-label="Type d'intervention">
                  {!(["URGENCE", "DIAGNOSTIC", "PANNE_MECANIQUE", "REVISION"].includes(typeIntervention)) && <option value={typeIntervention}>{typeIntervention}</option>}
                  <option value="URGENCE">Urgence</option><option value="DIAGNOSTIC">Diagnostic</option><option value="PANNE_MECANIQUE">Panne mécanique</option><option value="REVISION">Révision</option>
                </Select>}
                {differentDossier && <p className="mt-2 text-sm text-amber-800">Terminez le pointage de l&apos;autre dossier avant de pointer celui-ci.</p>}
                <Button type="button" disabled={!canEstimate || busy || !form.estimate || differentDossier || !selectedZone || isZoneUnavailable(selectedZone, rdv?.id, camion.id)} onClick={() => enter(rdv?.id, camion.id, typeIntervention, form)} className="mt-2 h-12 w-full text-base font-bold">
                  {previous ? <><ArrowRightLeft className="h-5 w-5" /> Clôturer {previous.zone.nom} et entrer ici</> : <><Clock3 className="h-5 w-5" /> Saisir estimation &amp; entrer</>}
                </Button>
              </article>;
            })}
            {query.trim() && loadedSearch !== query.trim() && failedSearch !== query.trim() && <p role="status" className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">Recherche des camions…</p>}
            {filteredRdv.length === 0 && filteredCamions.length === 0 && (!query.trim() || loadedSearch === query.trim()) && <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">{query.trim() ? "Aucun dossier ou camion ne correspond à la recherche." : "Aucun dossier pointable. Recherchez un camion enregistré."}</p>}
          </div>
          {query.trim() && loadedSearch === query.trim() && snapshot?.camions.length === 80 && <p className="mt-2 text-xs text-slate-500">Les 80 derniers camions correspondants sont affichés. Précisez la recherche si nécessaire.</p>}
        </section>

        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer font-bold text-slate-800">Configuration responsable · zones et oubli de pointage</summary>
          {!canConfigure && <p className="mt-2 text-sm text-slate-600">Configuration réservée au Chef d’atelier et au Directeur SAV.</p>}
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="space-y-2 rounded-lg bg-slate-50 p-3">
              <p className="text-sm font-semibold">Ajouter une zone</p>
              <div className="flex flex-wrap gap-2"><Select value={zoneType} disabled={!canConfigure} onChange={(event) => setZoneType(event.target.value as "POSTE" | "FOSSE")} className="w-auto"><option value="POSTE">Poste</option><option value="FOSSE">Fosse</option></Select><Input value={zoneNom} disabled={!canConfigure} onChange={(event) => setZoneNom(event.target.value)} placeholder="Ex. Poste diagnostic 1" className="min-w-[180px] flex-1" /><Button disabled={!canConfigure || !zoneNom.trim()} onClick={() => void createZone()}>Ajouter</Button></div>
            </div>
            <div className="space-y-2 rounded-lg bg-slate-50 p-3">
              <p className="text-sm font-semibold">Seuil « à vérifier »</p>
              <div className="flex gap-2"><Input type="number" min={1} max={72} value={seuilVerification} disabled={!canConfigure} onChange={(event) => setSeuilVerification(event.target.value)} aria-label="Seuil en heures" /><Button variant="outline" disabled={!canConfigure} onClick={() => void saveThreshold()}>Enregistrer ({seuilVerification} h)</Button></div>
            </div>
          </div>
        </details>

        <section className="space-y-3">
          <div className="flex items-end justify-between"><div><h2 className="text-lg font-bold text-slate-900">Camions en zone ({active.length})</h2><p className="text-xs text-slate-500">Chronomètres actualisés chaque seconde · rafraîchissement du statut toutes les 20 s</p></div></div>
          {active.map((entry) => {
            const elapsed = activeMinutes(entry.entreeAt, now);
            const color = pointageColor(elapsed, entry.estimationCouranteMin);
            const ratio = Math.min(100, Math.round((elapsed / entry.estimationCouranteMin) * 100));
            const edit = revision[entry.id] ?? { estimate: String(entry.estimationCouranteMin), motif: "" };
            const audit = correction[entry.id] ?? { champ: "entreeAt", valeur: localDateTime(entry.entreeAt), motif: "" };
            return <article key={entry.id} className={`rounded-xl border bg-white p-4 shadow-sm ${color === "red" ? "border-red-300" : color === "orange" ? "border-orange-300" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="text-xl font-black text-[#1e3a5f]">{entry.camion.immatriculation} <span className="text-sm font-normal text-slate-500">{entry.camion.client.raisonSociale}</span></h3><p className="text-sm text-slate-700">{zoneLabels[entry.zone.type as keyof typeof zoneLabels]} · {entry.zone.nom} · Estimation {entry.estimationCouranteMin} min {entry.tempsPrevuRdvMin ? `· RDV ${entry.tempsPrevuRdvMin} min · Écart planif. ${entry.ecartPlanificationMin !== null && entry.ecartPlanificationMin > 0 ? "+" : ""}${entry.ecartPlanificationMin ?? 0} min` : "· Urgence"}</p><p className="text-xs text-slate-500">{entry.rendezVous?.numeroTicket ?? "Sans rendez-vous"} · Depuis {new Date(entry.entreeAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}{entry.statut === "A_VERIFIER" ? " · À VÉRIFIER" : ""}</p></div>
                <div className="min-w-[140px] text-right"><p className={`font-mono text-3xl font-black ${color === "red" ? "text-red-700" : color === "orange" ? "text-orange-700" : "text-green-700"}`}>{fmt(elapsed)}</p><p className="text-xs text-slate-500">réel / estimé</p></div>
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={ratio} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full transition-all ${color === "red" ? "bg-red-600" : color === "orange" ? "bg-orange-500" : "bg-green-600"}`} style={{ width: `${ratio}%` }} /></div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <Button className="h-12 text-base font-bold" variant="destructive" disabled={!canEdit || busy} onClick={() => void send({ action: "SORTIR", pointageId: entry.id, clotureFinale: true })}><Check className="h-5 w-5" /> Pointer sortie</Button>
                <Button className="h-12 text-base font-bold" variant="outline" disabled={!canEstimate} onClick={() => setExpanded(expanded === `revision-${entry.id}` ? null : `revision-${entry.id}`)}>Réviser estimation</Button>
                <Button className="h-12 text-base font-bold" variant="outline" disabled={!canEstimate} onClick={() => {
                  const key = `move-${entry.id}`;
                  if (expanded !== key) {
                    const form = defaultForm(key, entry.rendezVousId, entry.camionId);
                    if (form.zoneId === entry.zoneId || !snapshot?.zones.some((zone) => zone.id === form.zoneId && !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId))) form.zoneId = snapshot?.zones.find((zone) => !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId))?.id ?? "";
                    setForms((values) => ({ ...values, [key]: form }));
                  }
                  setExpanded(expanded === key ? null : key);
                }}><ArrowRightLeft className="h-4 w-4" /> Déplacer de zone</Button>
              </div>
              {expanded === `revision-${entry.id}` && <div className="mt-3 grid gap-2 rounded-lg bg-blue-50 p-3 sm:grid-cols-[1fr_2fr_auto]">
                <Input type="number" min={1} max={1440} value={edit.estimate} disabled={!canEstimate} aria-label="Nouvelle estimation" onChange={(event) => setRevision((value) => ({ ...value, [entry.id]: { ...edit, estimate: event.target.value } }))} />
                <Input value={edit.motif} disabled={!canEstimate} placeholder="Motif de la révision obligatoire" onChange={(event) => setRevision((value) => ({ ...value, [entry.id]: { ...edit, motif: event.target.value } }))} />
                <Button disabled={!canEstimate || busy || edit.motif.trim().length < 3} onClick={() => sendRevision(entry)}>Valider</Button>
              </div>}
              {expanded === `move-${entry.id}` && <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Select aria-label="Nouvelle zone" value={defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).zoneId} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [`move-${entry.id}`]: { ...defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId), zoneId: event.target.value } }))}>
                  <option value="">Zone…</option>{snapshot?.zones.filter((zone) => zone.id !== entry.zoneId).map((zone) => <option key={zone.id} value={zone.id} disabled={isZoneUnavailable(zone, entry.rendezVousId, entry.camionId)}>{zoneLabels[zone.type]} · {zone.nom}{isZoneUnavailable(zone, entry.rendezVousId, entry.camionId) ? " · Occupée" : ""}</option>)}
                </Select>
                <Input type="number" min={1} max={1440} placeholder="Estimation en minutes" aria-label="Nouvelle estimation" value={defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).estimate} disabled={!canEstimate} onChange={(event) => setForms((values) => ({ ...values, [`move-${entry.id}`]: { ...defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId), estimate: event.target.value } }))} />
                <Button disabled={!canEstimate || busy || !defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).estimate || !snapshot?.zones.some((zone) => zone.id === defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId).zoneId && !isZoneUnavailable(zone, entry.rendezVousId, entry.camionId))} onClick={() => {
                  const form = defaultForm(`move-${entry.id}`, entry.rendezVousId, entry.camionId);
                  enter(entry.rendezVousId ?? undefined, entry.camionId, entry.typeIntervention, form);
                }}>Clôturer et entrer <ArrowRightLeft className="h-4 w-4" /></Button>
              </div>}
              {canRegulate ? <details className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <summary className="cursor-pointer text-sm font-bold text-amber-900">Régularisation responsable · audit requis</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
                  <Select value={audit.champ} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, champ: event.target.value, valeur: event.target.value === "estimationCouranteMin" ? String(entry.estimationCouranteMin) : event.target.value === "sortieAt" ? localDateTime(new Date(now - 60_000).toISOString()) : localDateTime(entry.entreeAt) } }))}><option value="entreeAt">Heure d&apos;entrée</option><option value="sortieAt">Heure de sortie / clôturer</option><option value="estimationCouranteMin">Estimation courante (min)</option></Select>
                  {audit.champ === "estimationCouranteMin" ? <Input type="number" min={1} max={1440} value={audit.valeur} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, valeur: event.target.value } }))} /> : <Input type="datetime-local" value={audit.valeur} onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, valeur: event.target.value } }))} />}
                  <Input value={audit.motif} placeholder="Motif obligatoire, conservé dans l'audit" onChange={(event) => setCorrection((value) => ({ ...value, [entry.id]: { ...audit, motif: event.target.value } }))} />
                  <Button variant="orange" disabled={busy || audit.motif.trim().length < 3 || !audit.valeur} onClick={() => sendCorrection(entry)}>Corriger</Button>
                </div>
              </details> : <p className="mt-3 text-xs text-slate-500">Régularisation manuelle réservée au Chef d’atelier et au Directeur SAV.</p>}
            </article>;
          })}
          {active.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Aucun camion actuellement en zone.</div>}
        </section>

        <p className="flex items-center justify-center gap-2 text-xs text-slate-500"><Clock3 className="h-3.5 w-3.5" /> Données issues du pointage déclaratif TruckSlot. {canRegulate && <Link className="font-semibold text-blue-700" href="/sav/directeur">Voir le cockpit <ArrowRightLeft className="inline h-3 w-3" /></Link>}</p>
      </div>
  );
}
