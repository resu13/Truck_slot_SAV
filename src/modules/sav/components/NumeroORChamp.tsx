"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { numeroORValide } from "../validators/or";

export function NumeroORChamp({ rdvId, numeroOR, canEdit, onSaved }: {
  rdvId: string;
  numeroOR: string | null;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(numeroOR ?? "");
  const [motif, setMotif] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valide = numeroORValide(numeroOR);
  const existant = Boolean(numeroOR?.trim());
  const change = value.trim() !== (numeroOR?.trim() ?? "");

  useEffect(() => {
    setValue(numeroOR ?? "");
    setMotif("");
    setError(null);
  }, [rdvId, numeroOR]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/sav/rdv/numero-or", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId, numeroOR: value, ...(motif.trim() ? { motif } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Impossible d'enregistrer le numéro OR.");
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d'enregistrer le numéro OR.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <p className={`text-xs font-bold ${valide ? "text-green-700" : "text-red-700"}`}>
      {valide ? "OR validé" : "OR manquant"}
    </p>
    {canEdit ? <>
      <label className="block text-xs font-semibold">
        N° OR / bon de commande *
        <Input aria-label="Numéro OR / bon de commande" required value={value} maxLength={100} disabled={busy} onChange={(event) => setValue(event.target.value)} className="max-w-xs" />
      </label>
      {existant && change && <label className="block text-xs font-semibold">
        Motif de modification *
        <Input aria-label="Motif de modification OR" required value={motif} maxLength={1000} disabled={busy} onChange={(event) => setMotif(event.target.value)} className="max-w-xs" />
      </label>}
      <Button type="button" size="sm" variant="outline" disabled={busy || !change || !numeroORValide(value) || (existant && !motif.trim())} onClick={() => void save()}>Enregistrer le N° OR</Button>
    </> : <p className="font-semibold">{numeroOR || "Non renseigné"}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
