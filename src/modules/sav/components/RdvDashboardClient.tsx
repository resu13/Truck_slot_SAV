"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { KPICards } from "./KPICards";
import { PlanningTimeline } from "./PlanningTimeline";
import { FicheIntervention } from "./FicheIntervention";
import { UrgenceForm } from "./UrgenceForm";
import type { AtelierMecanicien, AtelierRdv, AtelierTravee } from "../types";

type FiltreStatut = "TOUS" | "CONFIRME" | "ARRIVE" | "EN_COURS" | "EN_COURS_ATELIER" | "TERMINE_ATELIER" | "PRET_RETRAIT" | "CLOTURE" | "ANNULE";
type FiltreContrat = "TOUS" | "GARANTIE_CONSTRUCTEUR" | "CONTRAT_SERVICECARE" | "HORS_GARANTIE";

function getLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AtelierDashboardPage({
  canManage,
  canMarkArrival,
  canCreateEmergency,
  showHistoryShortcut,
}: {
  canManage: boolean;
  canMarkArrival: boolean;
  canCreateEmergency: boolean;
  showHistoryShortcut: boolean;
}) {
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [travees, setTravees] = useState<AtelierTravee[]>([]);
  const [mecaniciens, setMecaniciens] = useState<AtelierMecanicien[]>([]);
  const [rdvs, setRdvs] = useState<AtelierRdv[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [selectedRdv, setSelectedRdv] = useState<AtelierRdv | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [configuration, setConfiguration] = useState<"TOUS" | "SOLO" | "ATTELE">("TOUS");
  const [urgencesOnly, setUrgencesOnly] = useState(false);
  const [contrat, setContrat] = useState<FiltreContrat>("TOUS");
  const [statut, setStatut] = useState<FiltreStatut>("TOUS");

  useEffect(() => {
    const localToday = getLocalDate(new Date());
    setToday(localToday);
    setDate((current) => current || localToday);
  }, []);

  const chargerPlanning = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/sav/rdv?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de charger le planning.");
      setTravees(data.travees);
      setMecaniciens(data.mecaniciens);
      setRdvs(data.rdvs);
      setSelectedRdv((previous) =>
        previous ? (data.rdvs.find((rdv: AtelierRdv) => rdv.id === previous.id) ?? previous) : null
      );
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Erreur lors du chargement du planning.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    chargerPlanning();
    const interval = setInterval(chargerPlanning, 60_000);
    return () => clearInterval(interval);
  }, [chargerPlanning]);

  const rdvsFiltres = useMemo(() => rdvs.filter((rdv) => (
    (configuration === "TOUS" || rdv.configurationArrivee === configuration) &&
    (!urgencesOnly || rdv.typeIntervention === "URGENCE") &&
    (contrat === "TOUS" || rdv.client.typeContrat === contrat) &&
    (statut === "TOUS" || rdv.statut === statut)
  )), [rdvs, configuration, urgencesOnly, contrat, statut]);

  const dateAujourdhui = Boolean(date && date === today);

  return (
    <div className="space-y-5 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-700">
              {new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            <p className="text-xs text-slate-500">{rdvsFiltres.length} dossier(s) affiché(s)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={dateAujourdhui ? "default" : "outline"} onClick={() => setDate(today || getLocalDate(new Date()))}>
              Aujourd&apos;hui
            </Button>
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
              <CalendarDays className="h-4 w-4 text-slate-500" />
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Date du planning" className="h-8 w-auto border-none bg-transparent text-sm focus-visible:ring-0" />
            </div>
            <Button type="button" variant="outline" size="sm" onClick={chargerPlanning} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Actualiser
            </Button>
            {showHistoryShortcut && (
              <Link href="/atelier/historique">
                <Button type="button" variant="outline" size="sm">Historique</Button>
              </Link>
            )}
          </div>
        </div>

        <KPICards rdvs={rdvs} />

        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
            <SlidersHorizontal className="h-4 w-4" />
            Filtres rapides
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["TOUS", "SOLO", "ATTELE"] as const).map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={configuration === value ? "default" : "outline"}
                aria-pressed={configuration === value}
                onClick={() => setConfiguration(value)}
              >
                {value === "TOUS" ? "Tous les véhicules" : value}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant={urgencesOnly ? "orange" : "outline"}
              aria-pressed={urgencesOnly}
              onClick={() => setUrgencesOnly((active) => !active)}
            >
              Urgences
            </Button>
            <Select value={contrat} onChange={(event) => setContrat(event.target.value as FiltreContrat)} aria-label="Filtrer par prise en charge MAN" className="w-auto min-w-[190px]">
              <option value="TOUS">Toutes prises en charge</option>
              <option value="GARANTIE_CONSTRUCTEUR">Garantie constructeur</option>
              <option value="CONTRAT_SERVICECARE">ServiceCare</option>
              <option value="HORS_GARANTIE">Hors garantie</option>
            </Select>
            <Select value={statut} onChange={(event) => setStatut(event.target.value as FiltreStatut)} aria-label="Filtrer par statut" className="w-auto min-w-[160px]">
              <option value="TOUS">Tous les statuts</option>
              <option value="CONFIRME">Confirmé</option>
              <option value="ARRIVE">Arrivé</option>
              <option value="EN_COURS">En cours</option>
              <option value="EN_COURS_ATELIER">En cours atelier</option>
              <option value="TERMINE_ATELIER">Terminé atelier</option>
              <option value="PRET_RETRAIT">Prêt au retrait</option>
              <option value="CLOTURE">Clôturé</option>
              <option value="ANNULE">Annulé</option>
            </Select>
          </div>
        </section>

        {erreur && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {erreur}
          </div>
        )}

        {loading && rdvs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">Chargement du planning atelier…</div>
        ) : (
          <PlanningTimeline
            travees={travees}
            rdvs={rdvsFiltres}
            selectedDate={date}
            onSelectRdv={(rdv) => {
              setSelectedRdv(rdv);
              setModalOpen(true);
            }}
          />
        )}


      <FicheIntervention
        rdv={selectedRdv}
        open={modalOpen}
        mecaniciens={mecaniciens}
        rdvs={rdvs}
        onOpenChange={setModalOpen}
        onStatutUpdated={chargerPlanning}
        onAffectationUpdated={chargerPlanning}
        canManage={canManage}
        canMarkArrival={canMarkArrival}
      />
      {canCreateEmergency && <UrgenceForm onCreated={chargerPlanning} />}
    </div>
  );
}
