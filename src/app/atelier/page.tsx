"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Calendar, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KPICards } from "./components/KPICards";
import { PlanningTimeline } from "./components/PlanningTimeline";
import { FicheIntervention } from "./components/FicheIntervention";
import { UrgenceForm } from "./components/UrgenceForm";
import type { AtelierRdv, AtelierTravee } from "./types";

export default function AtelierDashboardPage() {
  const [date, setDate] = useState<string>("");
  const [travees, setTravees] = useState<AtelierTravee[]>([]);
  const [rdvs, setRdvs] = useState<AtelierRdv[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRdv, setSelectedRdv] = useState<AtelierRdv | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!date) {
      setDate(new Date().toISOString().split("T")[0]);
    }
  }, [date]);

  const chargerPlanning = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/atelier/rdv-jour?date=${date}`);
      const data = await res.json();
      setTravees(data.travees ?? []);
      setRdvs(data.rdvs ?? []);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    chargerPlanning();
    const interval = setInterval(chargerPlanning, 60000);
    return () => clearInterval(interval);
  }, [chargerPlanning]);

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-24">
      <header className="bg-[#1e3a5f] text-white py-4 px-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 font-bold text-lg">
              <span>🚛</span>
              <span>TruckSlot Atelier</span>
            </Link>
            <span className="hidden sm:inline-block text-xs px-2 py-0.5 rounded bg-white/15 text-slate-200">
              Planning &amp; Suivi SAV
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1">
              <Calendar className="h-4 w-4 text-slate-200" />
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-auto bg-transparent border-none text-white text-sm focus-visible:ring-0"
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={chargerPlanning}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Actualiser
            </Button>

            <Link href="/">
              <Button type="button" variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <KPICards rdvs={rdvs} travees={travees} />

        <PlanningTimeline
          travees={travees}
          rdvs={rdvs}
          selectedDate={date}
          onSelectRdv={(rdv) => {
            setSelectedRdv(rdv);
            setModalOpen(true);
          }}
        />
      </main>

      <FicheIntervention
        rdv={selectedRdv}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onStatutUpdated={chargerPlanning}
      />

      <UrgenceForm onCreated={chargerPlanning} />
    </div>
  );
}
