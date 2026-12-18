"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { TYPES_INTERVENTION_LABELS } from "@/lib/constants";

type Creneau = { dateDebut: string; dateFin: string; traveeId: string; traveeNom: string; traveeType: "FOSSE" | "SOL"; mecanicienNom: string };
type Result = { key: string; creneaux: Creneau[] };

export function SuggestionsCreneaux({ date }: { date: string }) {
  const [type, setType] = useState("DIAGNOSTIC");
  const [configuration, setConfiguration] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const key = `${date}:${type}:${configuration}`;
  const visible = result?.key === key ? result.creneaux : null;

  async function chercher() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const params = new URLSearchParams({ date, typeIntervention: type, configurationArrivee: configuration });
      const response = await fetch(`/api/creneaux?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Impossible de calculer les créneaux.");
      setResult({ key, creneaux: data.creneaux });
    } catch (caught) {
      setError({ key, message: caught instanceof Error ? caught.message : "Impossible de calculer les créneaux." });
    } finally {
      setLoading(false);
    }
  }

  return <section className="space-y-2 rounded-lg border border-slate-700 bg-slate-800 p-3">
    <h3 className="text-sm font-bold">Créneaux et ressources</h3>
    <Select aria-label="Type d’intervention pour les créneaux" value={type} onChange={(event) => setType(event.target.value)}>
      {["DIAGNOSTIC", "REVISION", "PANNE_MECANIQUE"].map((item) => <option key={item} value={item}>{TYPES_INTERVENTION_LABELS[item]}</option>)}
    </Select>
    <Select aria-label="Configuration pour les créneaux" value={configuration} onChange={(event) => setConfiguration(event.target.value)}>
      <option value="">Choisir solo ou attelé…</option><option value="SOLO">Solo</option><option value="ATTELE">Attelé</option>
    </Select>
    <Button type="button" size="sm" disabled={!date || !configuration || loading} onClick={() => void chercher()}>Rechercher les créneaux</Button>
    {error?.key === key && <p role="alert" className="text-xs text-red-300">{error.message}</p>}
    {visible && (visible.length ? <ul className="space-y-1 text-xs text-emerald-200">
      {visible.slice(0, 5).map((slot) => <li key={`${slot.dateDebut}-${slot.traveeId}`}>
        {new Date(slot.dateDebut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}–{new Date(slot.dateFin).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · {slot.traveeType === "FOSSE" ? "Fosse" : "Au sol"} · {slot.traveeNom} · {slot.mecanicienNom}
      </li>)}
    </ul> : <p className="text-xs text-slate-300">Aucun créneau disponible pour cette sélection.</p>)}
    <p className="text-xs text-slate-400">Suggestions non réservées. Les ressources sont revérifiées à la validation.</p>
  </section>;
}
