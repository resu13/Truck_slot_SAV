"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, User, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { CreneauSelectionne, StepBesoinData } from "../types";

interface Props {
  besoin: StepBesoinData;
  onBack: () => void;
  onSelectAndConfirm: (creneau: CreneauSelectionne) => void;
  submitting: boolean;
  erreurApi: string | null;
}

function getDefaultDateString(): string {
  const d = new Date();
  // Si dimanche, proposer lundi
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

export function StepCreneau({
  besoin,
  onBack,
  onSelectAndConfirm,
  submitting,
  erreurApi,
}: Props) {
  const [date, setDate] = useState<string>("");
  const [creneaux, setCreneaux] = useState<CreneauSelectionne[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!date) {
      setDate(getDefaultDateString());
    }
  }, [date]);

  useEffect(() => {
    if (!date) return;
    async function chargerCreneaux() {
      setLoading(true);
      setSelectedIdx(null);
      try {
        const params = new URLSearchParams({
          date,
          typeIntervention: besoin.typeIntervention,
          configurationArrivee: besoin.configurationArrivee,
        });
        const res = await fetch(`/api/creneaux?${params.toString()}`);
        const data = await res.json();
        setCreneaux(data.creneaux ?? []);
      } catch {
        setCreneaux([]);
      } finally {
        setLoading(false);
      }
    }
    chargerCreneaux();
  }, [date, besoin.typeIntervention, besoin.configurationArrivee]);

  function changerJour(delta: number) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + delta);
    setDate(d.toISOString().split("T")[0]);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[#1e3a5f]">
          <Calendar className="h-5 w-5" />
          3. Choix du créneau disponible
        </CardTitle>
        <CardDescription>
          Créneaux calculés en temps réel selon la disponibilité d&apos;une travée compatible et d&apos;un mécanicien.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5 flex-1 min-w-[200px]">
            <Label htmlFor="date-rdv">Date souhaitée</Label>
            <Input
              id="date-rdv"
              type="date"
              min={new Date().toISOString().split("T")[0]}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <Button type="button" variant="outline" onClick={() => changerJour(1)}>
            Jour suivant →
          </Button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Calcul des disponibilités atelier...
          </div>
        ) : creneaux.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              Aucun créneau disponible pour cette date (atelier fermé le dimanche, délai min. 2h ou capacité complète).
            </p>
            <Button type="button" variant="outline" onClick={() => changerJour(1)}>
              Essayer le lendemain
            </Button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
            {creneaux.map((c, idx) => {
              const debut = new Date(c.dateDebut);
              const fin = new Date(c.dateFin);
              const active = selectedIdx === idx;
              return (
                <button
                  key={`${c.dateDebut}-${c.traveeId}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`text-left p-4 rounded-xl border-2 transition-all ${
                    active
                      ? "border-[#1e3a5f] bg-blue-50/70 shadow-sm"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-[#1e3a5f] text-base">
                    <Clock className="h-4 w-4" />
                    {debut.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    {" — "}
                    {fin.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Wrench className="h-3.5 w-3.5 text-slate-400" />
                      {c.traveeNom}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      {c.mecanicienNom}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {erreurApi && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {erreurApi}
          </div>
        )}

        <div className="flex justify-between gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
            Retour
          </Button>
          <Button
            type="button"
            size="lg"
            disabled={selectedIdx === null || submitting}
            onClick={() => {
              if (selectedIdx !== null) {
                onSelectAndConfirm(creneaux[selectedIdx]);
              }
            }}
          >
            {submitting ? "Confirmation en cours..." : "Confirmer le rendez-vous"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
