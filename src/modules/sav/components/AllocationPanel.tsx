"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Select } from "@/components/ui/select";
import { GAMMES_MAN, calculerDureeProposee, gammeDepuisModele, operationsAutorisees, type GammeMan } from "@/lib/man-authorized-reference";
import type { AtelierRdv, AtelierTravee } from "../types";
import { nextWorkshopDay } from "@/lib/workshop-hours";
import { dureeAvecDerive } from "../services/historique-derive";

export function AllocationPanel({ traveesLibres, configuration, travees, zones, date, isToday, canEstimate, rdvs, historique, children }: {
  traveesLibres: AtelierTravee[] | null;
  configuration: "TOUS" | "SOLO" | "ATTELE";
  travees: number;
  zones: number;
  date: string;
  isToday: boolean;
  canEstimate: boolean;
  rdvs: AtelierRdv[];
  historique: Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>>;
  children?: ReactNode;
}) {
  const [rdvId, setRdvId] = useState("");
  const [gammeChoisie, setGammeChoisie] = useState<GammeMan | "">("");
  const [codes, setCodes] = useState<string[]>([]);
  const rdv = rdvs?.find((item) => item.id === rdvId);
  const gammeModele = rdv ? gammeDepuisModele(rdv.camion.modele) : null;
  const gamme = gammeModele ?? (gammeChoisie || null);
  const attele = rdv?.configurationArrivee === "ATTELE";
  const calcul = rdv ? calculerDureeProposee({ codesOperations: codes, gamme, estAttele: attele }) : null;
  const derive = gamme ? historique?.[gamme] : undefined;
  const recommande = calcul?.dureeMinutes == null ? null : dureeAvecDerive(calcul.dureeMinutes, derive?.mediane ?? null);
  const compatibles = traveesLibres?.filter((travee) => configuration !== "ATTELE" || travee.accepteAttele);
  const selectedDate = new Date(`${date}T12:00:00`);
  const next = Number.isNaN(selectedDate.getTime()) ? null : nextWorkshopDay(selectedDate).debut;
  return <aside aria-label="Suggestions automatiques et allocation" className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
    <header>
      <h2 className="text-sm font-extrabold uppercase tracking-wide text-white">Suggestions automatiques &amp; allocation</h2>
      <p className="mt-1 text-xs text-cyan-300">Calcul déterministe · Historique &amp; Capacité atelier</p>
    </header>
    {children}
    {canEstimate && <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-800 p-3">
      <h3 className="text-sm font-bold">Calcul de durée (Référentiel MAN)</h3>
      <Select aria-label="Dossier pour le calcul de durée" value={rdvId} onChange={(event) => { setRdvId(event.target.value); setGammeChoisie(""); setCodes([]); }}>
        <option value="">Choisir un dossier…</option>{rdvs.map((item) => <option key={item.id} value={item.id}>{item.numeroTicket} · {item.camion.immatriculation}</option>)}
      </Select>
      {rdv && <>
        <label className="block text-xs font-semibold">Gamme MAN {gammeModele ? "(modèle enregistré)" : "(à confirmer)"}
          <Select aria-label="Gamme MAN" value={gamme ?? ""} disabled={Boolean(gammeModele)} onChange={(event) => { setGammeChoisie(GAMMES_MAN.find((item) => item === event.target.value) ?? ""); setCodes([]); }}>
            <option value="">Non précisée</option>{GAMMES_MAN.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
        </label>
        <fieldset><legend className="mb-2 text-xs font-bold">Opérations autorisées</legend><div className="max-h-40 space-y-2 overflow-y-auto">
          {operationsAutorisees(gamme).map((operation) => <label key={operation.codeOperation} className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={codes.includes(operation.codeOperation)} onChange={(event) => setCodes((current) => event.target.checked ? [...current, operation.codeOperation] : current.filter((code) => code !== operation.codeOperation))} />
            <span>{operation.codeOperation} · {operation.libelle} · {operation.dureeMinutes} min{attele && operation.majorationAttelageMinutes ? ` · attelé +${operation.majorationAttelageMinutes} min` : ""}</span>
          </label>)}
        </div></fieldset>
        <p className="text-xs">Dérive historique 30 j : {derive?.mediane != null ? `${derive.mediane} min (${derive.dossiers} dossiers)` : "Données insuffisantes"}</p>
        {calcul?.dureeMinutes != null && recommande != null && <p className="text-xs">Référentiel et attelage : {calcul.dureeMinutes} min · durée recommandée : <strong>{recommande} min</strong>{derive?.mediane == null ? " (sans dérive)" : " (dérive incluse)"}</p>}
        <Link href="/sav/pointage" className="inline-block text-xs font-semibold text-cyan-300 underline">Ouvrir le pointage pour appliquer ou ajuster</Link>
      </>}
    </section>}
    <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
      <h3 className="text-sm font-bold">Résolution conflit</h3>
      {compatibles === undefined
        ? <p className="mt-2 text-sm text-slate-300">{isToday ? "Disponibilité instantanée indisponible : vérifiez les horaires et actualisez le planning." : "Disponibilité instantanée uniquement pour la journée en cours."}</p>
        : compatibles.length
          ? <><p className="mt-2 text-sm text-emerald-300">Emplacements libres compatibles à cet instant :</p>
              <ul className="mt-1 space-y-1 text-sm">{compatibles.map((travee) => <li key={travee.id}>{travee.type === "FOSSE" ? "Fosse" : "Au sol"} · {travee.nom} · {travee.accepteAttele ? "attelé accepté" : "solo"}</li>)}</ul></>
          : <p className="mt-2 text-sm text-amber-300">Aucun emplacement libre compatible à cet instant.
              {next && <> Envisagez un report le {next.toLocaleDateString("fr-FR")} (disponibilité à vérifier).</>}
            </p>}
      <p className="mt-3 text-xs text-slate-400">Pistes non réservées, à vérifier avant toute affectation. Les disponibilités peuvent changer.</p>
    </section>
    <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
      <h3 className="text-sm font-bold">Ressources &amp; Règles</h3>
      <ul className="mt-2 space-y-2 text-xs text-slate-200">
        <li>Jours ouvrés : LUN–SAM (hors dimanche)</li>
        <li>Seuil d’alerte configurable : 1–72 h</li>
        <li>Capacité atelier : {travees + zones} emplacement(s)</li>
      </ul>
    </section>
  </aside>;
}
