"use client";

import { Check } from "lucide-react";

const ETAPES = [
  { num: 1, label: "Véhicule" },
  { num: 2, label: "Besoin" },
  { num: 3, label: "Créneau" },
  { num: 4, label: "Confirmation" },
];

export function StepIndicateur({ etapeActuelle }: { etapeActuelle: number }) {
  return (
    <div className="w-full py-4">
      <div className="flex items-center justify-between max-w-xl mx-auto">
        {ETAPES.map((etape, index) => {
          const termine = etapeActuelle > etape.num;
          const actif = etapeActuelle === etape.num;
          return (
            <div key={etape.num} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    termine
                      ? "bg-[#22c55e] text-white"
                      : actif
                      ? "bg-[#1e3a5f] text-white ring-4 ring-[#1e3a5f]/20"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {termine ? <Check className="h-4 w-4" /> : etape.num}
                </div>
                <span
                  className={`text-xs font-medium ${
                    actif || termine ? "text-[#1e3a5f]" : "text-slate-400"
                  }`}
                >
                  {etape.label}
                </span>
              </div>
              {index < ETAPES.length - 1 && (
                <div
                  className={`h-0.5 flex-1 mx-2 -mt-5 ${
                    etapeActuelle > etape.num ? "bg-[#22c55e]" : "bg-slate-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
