import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Truck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { AtelierRdv, AtelierTravee } from "../types";

function getOpeningMinutes(date: string): number {
  const day = new Date(`${date}T12:00:00`).getDay();
  if (day === 0) return 0;
  return day === 6 ? 5 * 60 : 10 * 60;
}

function getOccupiedMinutes(rdvs: AtelierRdv[], travees: AtelierTravee[], date: string): number {
  const startOfDay = new Date(`${date}T08:00:00`).getTime();
  const endOfDay = startOfDay + getOpeningMinutes(date) * 60_000;
  return travees.reduce((total, travee) => {
    const intervals = rdvs
      .filter((rdv) => rdv.traveeId === travee.id && rdv.statut !== "ANNULE")
      .map((rdv) => ({
        start: Math.max(startOfDay, new Date(rdv.dateDebut).getTime()),
        end: Math.min(endOfDay, new Date(rdv.dateFin).getTime()),
      }))
      .filter((interval) => interval.end > interval.start)
      .sort((a, b) => a.start - b.start);

    let occupied = 0;
    let current: { start: number; end: number } | null = null;
    for (const interval of intervals) {
      if (!current) {
        current = interval;
      } else if (interval.start <= current.end) {
        current.end = Math.max(current.end, interval.end);
      } else {
        occupied += current.end - current.start;
        current = interval;
      }
    }
    if (current) occupied += current.end - current.start;
    return total + occupied;
  }, 0);
}

export function KPICards({
  rdvs,
  travees,
  date,
}: {
  rdvs: AtelierRdv[];
  travees: AtelierTravee[];
  date: string;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
  }, [date]);

  const attendus = rdvs.filter((rdv) => rdv.statut === "CONFIRME").length;
  const prets = rdvs.filter((rdv) => rdv.statut === "PRET_RETRAIT").length;
  const retards = rdvs.filter((rdv) => {
    const debut = new Date(rdv.dateDebut).getTime();
    const fin = new Date(rdv.dateFin).getTime();
    return (
      (rdv.statut === "CONFIRME" && now - debut > 30 * 60_000) ||
      ((rdv.statut === "ARRIVE" || rdv.statut === "EN_COURS") && now - fin > 30 * 60_000)
    );
  }).length;
  const capacite = travees.length * getOpeningMinutes(date);
  const occupation = capacite
    ? Math.min(100, Math.round((getOccupiedMinutes(rdvs, travees, date) / (capacite * 60_000)) * 100))
    : 0;

  const cards = [
    { label: "Véhicules attendus", value: attendus, icon: Truck, color: "text-[#1e3a5f]", bg: "bg-blue-50" },
    { label: "Occupation des travées", value: `${occupation}%`, icon: Clock3, color: "text-slate-700", bg: "bg-slate-100" },
    { label: "Prêts en attente de retrait", value: prets, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-50" },
    { label: "Alertes retard (> 30 min)", value: retards, icon: AlertTriangle, color: retards ? "text-red-600" : "text-slate-600", bg: retards ? "bg-red-50" : "bg-slate-100" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, color, bg }) => (
        <Card key={label} className={label.startsWith("Alertes") && retards ? "border-red-200" : ""}>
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
