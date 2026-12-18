"use client";

import { useEffect, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Clock, User, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  return formatDateLocale(d);
}

function formatDateLocale(date: Date): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}

export function StepCreneau({
  besoin,
  onBack,
  onSelectAndConfirm,
  submitting,
  erreurApi,
}: Props) {
  const [date, setDate] = useState<string>(getDefaultDateString);
  const [moisAffiche, setMoisAffiche] = useState(() => {
    const initialDate = new Date(`${getDefaultDateString()}T12:00:00`);
    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });
  const [creneaux, setCreneaux] = useState<CreneauSelectionne[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const aujourdhui = new Date();
  aujourdhui.setHours(0, 0, 0, 0);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    async function chargerCreneaux() {
      setLoading(true);
      setSelectedIdx(null);
      setErreurChargement(null);
      try {
        const params = new URLSearchParams({
          date,
          typeIntervention: besoin.typeIntervention,
          configurationArrivee: besoin.configurationArrivee,
        });
        const res = await fetch(`/api/creneaux?${params.toString()}`, { signal: controller.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Impossible de charger les créneaux.");
        setCreneaux(data.creneaux ?? []);
      } catch (error) {
        if (!controller.signal.aborted) {
          setCreneaux([]);
          setErreurChargement(error instanceof Error ? error.message : "Impossible de charger les créneaux.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    chargerCreneaux();
    return () => controller.abort();
  }, [date, besoin.typeIntervention, besoin.configurationArrivee]);

  function changerJour(delta: number) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + delta);
    while (d.getDay() === 0) d.setDate(d.getDate() + delta);
    setDate(formatDateLocale(d));
    setMoisAffiche(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  function changerMois(delta: number) {
    const prochainMois = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth() + delta, 1);
    const premiereDate = new Date(prochainMois);
    if (premiereDate < aujourdhui) premiereDate.setTime(aujourdhui.getTime());
    while (premiereDate.getDay() === 0) premiereDate.setDate(premiereDate.getDate() + 1);
    setMoisAffiche(prochainMois);
    setDate(formatDateLocale(premiereDate));
  }

  const premierJourDuMois = new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), 1);
  const decalageLundi = (premierJourDuMois.getDay() + 6) % 7;
  const joursCalendrier = Array.from({ length: 42 }, (_, index) =>
    new Date(moisAffiche.getFullYear(), moisAffiche.getMonth(), index - decalageLundi + 1),
  );
  const debutMoisCourant = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1);
  const peutAfficherMoisPrecedent = premierJourDuMois > debutMoisCourant;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[#1e3a5f]">
          <Calendar className="h-5 w-5" />
          3. Choix du créneau disponible
        </CardTitle>
        <CardDescription>
          Créneaux calculés en temps réel selon la disponibilité d&apos;un emplacement compatible et d&apos;un mécanicien.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <section aria-label="Calendrier des rendez-vous" className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-800">Date souhaitée</p>
              <p className="mt-1 text-xs text-slate-500">Les dimanches et les dates passées sont désactivés.</p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Mois précédent"
                disabled={!peutAfficherMoisPrecedent}
                onClick={() => changerMois(-1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <p aria-live="polite" className="min-w-36 text-center font-semibold capitalize text-[#1e3a5f]">
                {moisAffiche.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
              </p>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Mois suivant"
                onClick={() => changerMois(1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
            {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((jour) => (
              <span key={jour} className="py-2">{jour}</span>
            ))}
            {joursCalendrier.map((jour) => {
              const jourSelectionnable =
                jour.getMonth() === moisAffiche.getMonth() &&
                jour >= aujourdhui &&
                jour.getDay() !== 0;
              const jourValue = formatDateLocale(jour);
              const selectionne = jourValue === date;
              return (
                <button
                  key={jourValue}
                  type="button"
                  disabled={!jourSelectionnable}
                  aria-label={jour.toLocaleDateString("fr-FR", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                  aria-pressed={selectionne}
                  onClick={() => setDate(jourValue)}
                  className={`h-10 rounded-lg text-sm transition-colors ${
                    selectionne
                      ? "bg-[#1e3a5f] font-bold text-white"
                      : jourSelectionnable
                        ? "text-slate-800 hover:bg-blue-50"
                        : "cursor-not-allowed text-slate-300"
                  }`}
                >
                  {jour.getDate()}
                </button>
              );
            })}
          </div>
          <Button type="button" variant="outline" className="mt-3" onClick={() => changerJour(1)}>
            Jour ouvert suivant →
          </Button>
        </section>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Calcul des disponibilités atelier...
          </div>
        ) : erreurChargement ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
            {erreurChargement}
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
                      {c.traveeType === "FOSSE" ? "Fosse" : "Au sol"} · {c.traveeNom}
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
