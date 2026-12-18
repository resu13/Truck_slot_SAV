import { AlertTriangle, CalendarDays, CheckCircle2, Clock3, Truck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { selectionnerDossiersEnCours } from "../services/planning-en-cours";
import type { AtelierPointageActif, AtelierRdv, AtelierReport } from "../types";

export function KPICards({ rdvs, reports, pointages, showOngoing = true }: {
  rdvs: AtelierRdv[];
  reports: AtelierReport[];
  pointages: AtelierPointageActif[];
  showOngoing?: boolean;
}) {
  const activeRdvs = rdvs.filter((rdv) => rdv.statut !== "ANNULE");
  const attendus = activeRdvs.filter((rdv) => rdv.statut === "CONFIRME").length;
  const enCours = selectionnerDossiersEnCours(rdvs, reports, pointages).size;
  const prets = activeRdvs.filter((rdv) => rdv.statut === "PRET_RETRAIT").length;
  const urgences = activeRdvs.filter((rdv) => rdv.typeIntervention === "URGENCE").length;

  const cards = [
    { label: "RDV du jour", value: activeRdvs.length, icon: CalendarDays, color: "text-[#1e3a5f]", bg: "bg-blue-50" },
    { label: "Arrivées attendues", value: attendus, icon: Truck, color: "text-slate-700", bg: "bg-slate-100" },
    { label: "Dossiers en cours", value: enCours, icon: Clock3, color: "text-orange-700", bg: "bg-orange-50" },
    { label: "Prêts au retrait", value: prets, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-50" },
    { label: "Urgences", value: urgences, icon: AlertTriangle, color: urgences ? "text-red-600" : "text-slate-600", bg: urgences ? "bg-red-50" : "bg-slate-100" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
      {cards.filter(({ label }) => showOngoing || label !== "Dossiers en cours").map(({ label, value, icon: Icon, color, bg }) => (
        <Card key={label} className={label === "Urgences" && urgences ? "border-red-200" : ""}>
          <CardContent className="flex items-center justify-between gap-2 p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className={`mt-1 text-2xl font-extrabold ${color}`}>{value}</p>
            </div>
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bg} ${color}`}>
              <Icon className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
