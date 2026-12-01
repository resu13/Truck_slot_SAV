"use client";

import { useEffect, useState } from "react";
import { STATUTS_COULEURS, STATUTS_LABELS, TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import type { AtelierRdv, AtelierTravee } from "../types";

function getLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getContractLabel(type: string): string {
  switch (type) {
    case "GARANTIE_CONSTRUCTEUR": return "Garantie constructeur";
    case "CONTRAT_SERVICECARE": return "ServiceCare";
    default: return "Hors garantie";
  }
}

export function PlanningTimeline({
  travees,
  rdvs,
  selectedDate,
  onSelectRdv,
}: {
  travees: AtelierTravee[];
  rdvs: AtelierRdv[];
  selectedDate: string;
  onSelectRdv: (rdv: AtelierRdv) => void;
}) {
  const [nowPct, setNowPct] = useState<number | null>(null);
  const day = selectedDate ? new Date(`${selectedDate}T12:00:00`).getDay() : 1;
  const debutMin = 8 * 60;
  const totalMin = day === 0 ? 0 : day === 6 ? 5 * 60 : 10 * 60;
  const hours = Array.from({ length: totalMin / 60 }, (_, index) => index + 8);

  useEffect(() => {
    const updateLine = () => {
      const now = new Date();
      if (selectedDate !== getLocalDate(now) || totalMin === 0) {
        setNowPct(null);
        return;
      }
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const pct = ((nowMin - debutMin) / totalMin) * 100;
      setNowPct(pct >= 0 && pct <= 100 ? pct : null);
    };

    updateLine();
    const timer = setInterval(updateLine, 60000);
    return () => clearInterval(timer);
  }, [selectedDate, totalMin]);

  const rdvsSansTravee = rdvs.filter((rdv) => !rdv.traveeId);

  if (totalMin === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-600">
        L&apos;atelier est fermé le dimanche.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="min-w-[880px]">
          <div className="grid grid-cols-[200px_1fr] border-b border-slate-200 bg-slate-50">
            <div className="border-r border-slate-200 p-3 text-xs font-bold uppercase tracking-wider text-slate-600">
              Travée atelier
            </div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
              {hours.map((hour) => (
                <div key={hour} className="border-r border-slate-200 p-3 text-xs font-semibold text-slate-500 last:border-r-0">
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>
          </div>

          <div className="relative divide-y divide-slate-200">
            {travees.map((travee) => {
              const rdvsTravee = rdvs.filter((rdv) => rdv.traveeId === travee.id);
              return (
                <div key={travee.id} className="grid min-h-[112px] grid-cols-[200px_1fr]">
                  <div className="flex flex-col justify-center border-r border-slate-200 bg-slate-50/60 p-3">
                    <span className="text-sm font-bold text-[#1e3a5f]">{travee.nom}</span>
                    <span className={`mt-1 w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold ${travee.accepteAttele ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"}`}>
                      {travee.accepteAttele ? "Ensemble attelé accepté" : "Tracteur seul"}
                    </span>
                  </div>
                  <div className="relative bg-white">
                    <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
                      {hours.map((hour) => <div key={hour} className="h-full border-r border-slate-100 last:border-r-0" />)}
                    </div>
                    {nowPct !== null && (
                      <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-red-500" style={{ left: `${nowPct}%` }} />
                    )}
                    {rdvsTravee.map((rdv) => {
                      const start = new Date(rdv.dateDebut);
                      const end = new Date(rdv.dateFin);
                      const startMin = start.getHours() * 60 + start.getMinutes();
                      const endMin = end.getHours() * 60 + end.getMinutes();
                      const leftPct = Math.max(0, ((startMin - debutMin) / totalMin) * 100);
                      const widthPct = Math.max(5, Math.min(100 - leftPct, ((endMin - startMin) / totalMin) * 100));
                      const colors = rdv.statut === "ANNULE"
                        ? "border-slate-300 bg-slate-100 text-slate-600"
                        : STATUTS_COULEURS[rdv.statut] ?? "border-blue-200 bg-blue-100 text-blue-800";
                      return (
                        <button
                          key={rdv.id}
                          type="button"
                          onClick={() => onSelectRdv(rdv)}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-2 bottom-2 z-10 overflow-hidden rounded-lg border px-2.5 py-1.5 text-left shadow-sm transition hover:shadow-md ${colors}`}
                          aria-label={`Dossier ${rdv.numeroTicket}, ${rdv.camion.immatriculation}, ${rdv.statut}`}
                        >
                          <div className="truncate font-mono text-[10px] font-bold">{rdv.numeroTicket}</div>
                          <div className="truncate text-xs font-extrabold">{rdv.camion.immatriculation} · {rdv.camion.marque} {rdv.camion.modele}</div>
                          <div className="truncate text-[10px]">
                            {start.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}–{end.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{rdv.configurationArrivee}</span>
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{getContractLabel(rdv.client.typeContrat)}</span>
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{STATUTS_LABELS[rdv.statut] ?? rdv.statut}</span>
                          </div>
                          <div className="truncate text-[10px] opacity-90">
                            {rdv.mecanicien?.nom ?? "À affecter"}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {rdvsSansTravee.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-2 text-sm font-bold text-amber-900">
            Dossiers sans travée affectée ({rdvsSansTravee.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {rdvsSansTravee.map((rdv) => (
              <button
                key={rdv.id}
                type="button"
                onClick={() => onSelectRdv(rdv)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-amber-100"
              >
                {rdv.numeroTicket} · {rdv.camion.immatriculation} · À affecter
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
