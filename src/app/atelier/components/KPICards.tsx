import { Truck, Wrench, CheckCircle2, BarChart3 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { AtelierRdv, AtelierTravee } from "../types";

export function KPICards({
  rdvs,
  travees,
}: {
  rdvs: AtelierRdv[];
  travees: AtelierTravee[];
}) {
  const attendus = rdvs.filter((r) => r.statut === "CONFIRME").length;
  const enCours = rdvs.filter(
    (r) => r.statut === "EN_COURS" || r.statut === "ARRIVE"
  ).length;
  const prets = rdvs.filter((r) => r.statut === "PRET_RETRAIT").length;

  // Capacité journalière : 10h (600 min) par travée active
  const capaciteTotaleMin = Math.max(1, travees.length * 600);
  const minutesPlanifiees = rdvs
    .filter((r) => r.statut !== "ANNULE")
    .reduce((acc, r) => acc + r.dureeMinutes, 0);
  const tauxOccupation = Math.min(
    100,
    Math.round((minutesPlanifiees / capaciteTotaleMin) * 100)
  );

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Camions attendus
            </p>
            <p className="text-2xl font-extrabold text-[#1e3a5f] mt-1">
              {attendus}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-blue-50 text-[#1e3a5f] flex items-center justify-center">
            <Truck className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              En cours / Arrivés
            </p>
            <p className="text-2xl font-extrabold text-[#f97316] mt-1">
              {enCours}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-orange-50 text-[#f97316] flex items-center justify-center">
            <Wrench className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      <Card className={prets > 0 ? "border-green-300 bg-green-50/30" : ""}>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Prêts au retrait
            </p>
            <p className="text-2xl font-extrabold text-[#22c55e] mt-1">
              {prets}
            </p>
          </div>
          <div
            className={`h-11 w-11 rounded-xl bg-green-100 text-[#22c55e] flex items-center justify-center ${
              prets > 0 ? "animate-pulse" : ""
            }`}
          >
            <CheckCircle2 className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Occupation travées
            </p>
            <p className="text-2xl font-extrabold text-slate-800 mt-1">
              {tauxOccupation}%
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <BarChart3 className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
