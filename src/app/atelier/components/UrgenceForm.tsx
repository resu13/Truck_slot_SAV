"use client";

import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import type { AtelierMecanicien, AtelierTravee } from "../types";

export function UrgenceForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [travees, setTravees] = useState<AtelierTravee[]>([]);
  const [mecaniciens, setMecaniciens] = useState<AtelierMecanicien[]>([]);
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [immatriculation, setImmatriculation] = useState("");
  const [marque, setMarque] = useState("Renault");
  const [modele, setModele] = useState("T480");
  const [raisonSociale, setRaisonSociale] = useState("");
  const [kilometrage, setKilometrage] = useState("0");
  const [configurationArrivee, setConfigurationArrivee] = useState<"SOLO" | "ATTELE">("SOLO");
  const [descriptionPanne, setDescriptionPanne] = useState("");
  const [traveeId, setTraveeId] = useState("");
  const [mecanicienId, setMecanicienId] = useState("");

  useEffect(() => {
    if (!open) return;
    fetch("/api/atelier/travees-libres")
      .then((r) => r.json())
      .then((d) => {
        const tr: AtelierTravee[] = d.traveesLibres ?? [];
        const mec: AtelierMecanicien[] = d.mecaniciens ?? [];
        setTravees(tr);
        setMecaniciens(mec);
        if (tr.length > 0) setTraveeId(tr[0].id);
        if (mec.length > 0) setMecanicienId(mec[0].id);
      })
      .catch(() => {});
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/atelier/urgence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          immatriculation,
          marque,
          modele,
          raisonSociale: raisonSociale || "Client Urgence",
          kilometrage: Number(kilometrage) || 0,
          configurationArrivee,
          descriptionPanne,
          traveeId,
          mecanicienId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.error ?? "Erreur lors de l'enregistrement.");
      } else {
        setOpen(false);
        setImmatriculation("");
        setDescriptionPanne("");
        onCreated();
      }
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="orange"
        size="lg"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 rounded-full shadow-xl px-6"
      >
        <Zap className="h-5 w-5" />
        Urgence / Sans RDV
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#f97316]">
            <Zap className="h-5 w-5" />
            Entrée Urgence / Sans RDV
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <DialogContent className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Immatriculation *</Label>
                <Input
                  required
                  placeholder="EX-999-ZZ"
                  className="uppercase font-mono"
                  value={immatriculation}
                  onChange={(e) => setImmatriculation(e.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Société (si nouveau)</Label>
                <Input
                  placeholder="Transports..."
                  value={raisonSociale}
                  onChange={(e) => setRaisonSociale(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Marque</Label>
                <Input value={marque} onChange={(e) => setMarque(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Modèle</Label>
                <Input value={modele} onChange={(e) => setModele(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Kilométrage</Label>
                <Input
                  type="number"
                  value={kilometrage}
                  onChange={(e) => setKilometrage(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Configuration</Label>
                <Select
                  value={configurationArrivee}
                  onChange={(e) =>
                    setConfigurationArrivee(e.target.value as "SOLO" | "ATTELE")
                  }
                >
                  <option value="SOLO">Tracteur seul (Solo)</option>
                  <option value="ATTELE">Avec remorque (Attelé)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Travée disponible *</Label>
                <Select
                  value={traveeId}
                  onChange={(e) => setTraveeId(e.target.value)}
                >
                  {travees.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nom} {t.accepteAttele ? "(Attelé OK)" : "(Solo)"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Mécanicien assigné *</Label>
                <Select
                  value={mecanicienId}
                  onChange={(e) => setMecanicienId(e.target.value)}
                >
                  {mecaniciens.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nom} ({m.specialite})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description de la panne urgente *</Label>
              <Textarea
                required
                placeholder="Ex : Flexible hydraulique éclaté, camion remorqué..."
                value={descriptionPanne}
                onChange={(e) => setDescriptionPanne(e.target.value)}
              />
            </div>

            {erreur && <p className="text-sm text-red-600">{erreur}</p>}
          </DialogContent>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="orange" disabled={loading}>
              {loading ? "Création..." : "Ouvrir l'intervention immédiate"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
