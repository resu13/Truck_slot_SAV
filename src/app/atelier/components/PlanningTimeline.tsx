"use client";

import { useEffect, useState } from "react";
import { STATUTS_COULEURS } from "@/lib/constants";
import type { AtelierRdv, AtelierTravee } from "../types";

const HEURES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]; // 08h00 -> 18h00 (10h)
const DEBUT_MIN = 8 * 60;
const TOTAL_MIN = 10 * 60;

function getInitiales(nom?: string | null): string {
  if (!nom) return "—";
  return nom
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 3);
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

  useEffect(() => {
    const updateLine = () => {
      const now = new Date();
      const todayStr = now.toISOString().split("T")[0];
      if (selectedDate !== todayStr) {
        setNowPct(null);
        return;
      }
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const pct = ((nowMin - DEBUT_MIN) / TOTAL_MIN) * 100;
      setNowPct(pct >= 0 && pct <= 100 ? pct : null);
    };

    updateLine();
    const timer = setInterval(updateLine, 60000);
    return () => clearInterval(timer);
  }, [selectedDate]);

  const afficherLigneHeure = nowPct !== null;

  const rdvsSansTravee = rdvs.filter((r) => !r.traveeId);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
        <div className="min-w-[880px]">
          {/* En-tête des heures */}
          <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 bg-slate-50">
            <div className="p-3 text-xs font-bold uppercase tracking-wider text-slate-600 border-r border-slate-200">
              Travée / Baie
            </div>
            <div className="grid grid-cols-10">
              {HEURES.map((h) => (
                <div
                  key={h}
                  className="p-3 text-xs font-semibold text-slate-500 border-r border-slate-200 last:border-r-0"
                >
                  {String(h).padStart(2, "0")}:00
                </div>
              ))}
            </div>
          </div>

          {/* Lignes des travées */}
          <div className="divide-y divide-slate-200 relative">
            {travees.map((travee) => {
              const rdvsTravee = rdvs.filter((r) => r.traveeId === travee.id);

              return (
                <div
                  key={travee.id}
                  className="grid grid-cols-[180px_1fr] min-h-[76px]"
                >
                  <div className="p-3 border-r border-slate-200 flex flex-col justify-center bg-slate-50/40">
                    <span className="text-sm font-bold text-[#1e3a5f]">
                      {travee.nom}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {travee.accepteAttele ? "Accepte Attelé" : "Solo uniquement"}
                    </span>
                  </div>

                  <div className="relative bg-white">
                    {/* Quadrillage vertical */}
                    <div className="absolute inset-0 grid grid-cols-10 pointer-events-none">
                      {HEURES.map((h) => (
                        <div
                          key={h}
                          className="border-r border-slate-100 last:border-r-0 h-full"
                        />
                      ))}
                    </div>

                    {/* Ligne rouge heure actuelle */}
                    {afficherLigneHeure && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-20 pointer-events-none"
                        style={{ left: `${nowPct}%` }}
                      />
                    )}

                    {/* Blocs RDV */}
                    {rdvsTravee.map((rdv) => {
                      const dDebut = new Date(rdv.dateDebut);
                      const dFin = new Date(rdv.dateFin);
                      const startMin =
                        dDebut.getHours() * 60 + dDebut.getMinutes();
                      const endMin = dFin.getHours() * 60 + dFin.getMinutes();

                      const leftPct = Math.max(
                        0,
                        ((startMin - DEBUT_MIN) / TOTAL_MIN) * 100
                      );
                      const widthPct = Math.min(
                        100 - leftPct,
                        Math.max(5, ((endMin - startMin) / TOTAL_MIN) * 100)
                      );

                      const colorClass =
                        STATUTS_COULEURS[rdv.statut] ??
                        "bg-blue-100 text-blue-800 border-blue-200";

                      return (
                        <button
                          key={rdv.id}
                          type="button"
                          onClick={() => onSelectRdv(rdv)}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-2 bottom-2 rounded-lg border px-2.5 py-1 text-left shadow-xs hover:shadow-md transition-all overflow-hidden z-10 ${colorClass}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-xs truncate">
                              {rdv.camion.immatriculation}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white/70 shrink-0">
                              {getInitiales(rdv.mecanicien?.nom)}
                            </span>
                          </div>
                          <div className="text-[11px] truncate opacity-90">
                            {rdv.client.raisonSociale}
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
          <h4 className="text-sm font-bold text-amber-900 mb-2">
            Rendez-vous en attente d&apos;affectation de travée ({rdvsSansTravee.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {rdvsSansTravee.map((rdv) => (
              <button
                key={rdv.id}
                type="button"
                onClick={() => onSelectRdv(rdv)}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-slate-800 hover:bg-amber-100"
              >
                {rdv.camion.immatriculation} •{" "}
                {new Date(rdv.dateDebut).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
