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
import { DepassementsPlanning } from "./DepassementsPlanning";
import { AllocationPanel } from "./AllocationPanel";
import { SuggestionsCreneaux } from "./SuggestionsCreneaux";
import { usePlanningDate } from "./PlanningDate";
import type { GammeMan } from "@/lib/man-authorized-reference";
import { pointagesVisiblesSurDate } from "../services/planning-en-cours";
import type { AtelierMecanicien, AtelierRdv, AtelierReport, AtelierTravee, AtelierZone, AtelierPointageActif } from "../types";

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
  canViewPointage,
  canEstimate,
}: {
  canManage: boolean;
  canMarkArrival: boolean;
  canCreateEmergency: boolean;
  showHistoryShortcut: boolean;
  canViewPointage: boolean;
  canEstimate: boolean;
}) {
  const [date, setDate] = useState("");
  usePlanningDate(date);
  const [today, setToday] = useState("");
  const [travees, setTravees] = useState<AtelierTravee[]>([]);
  const [disponibilites, setDisponibilites] = useState<{ date: string; travees: AtelierTravee[] | null } | null>(null);
  const [deriveHistorique, setDeriveHistorique] = useState<Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>>>({});
  const [zones, setZones] = useState<AtelierZone[]>([]);
  const [mecaniciens, setMecaniciens] = useState<AtelierMecanicien[]>([]);
  const [rdvs, setRdvs] = useState<AtelierRdv[]>([]);
  const [reports, setReports] = useState<AtelierReport[]>([]);
  const [pointagesActifs, setPointagesActifs] = useState<AtelierPointageActif[]>([]);
  const [maintenant, setMaintenant] = useState(0);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [selectedRdv, setSelectedRdv] = useState<AtelierRdv | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [configuration, setConfiguration] = useState<"TOUS" | "SOLO" | "ATTELE">("TOUS");
  const [urgencesOnly, setUrgencesOnly] = useState(false);
  const [contrat, setContrat] = useState<FiltreContrat>("TOUS");
  const [statut, setStatut] = useState<FiltreStatut>("TOUS");
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const localToday = getLocalDate(new Date());
    setToday(localToday);
    setDate((current) => current || localToday);
    setMaintenant(Date.now());
    const timer = setInterval(() => {
      const current = new Date();
      setMaintenant(current.getTime());
      setToday(getLocalDate(current));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const chargerPlanning = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    setDisponibilites(null);
    setErreur(null);
    try {
      const res = await fetch(`/api/sav/rdv?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de charger le planning.");
      setTravees(data.travees);
      setDisponibilites({ date, travees: data.traveesLibres });
      setDeriveHistorique(data.deriveHistorique ?? {});
      setZones(data.zones ?? []);
      setMecaniciens(data.mecaniciens);
      setRdvs(data.rdvs);
      setReports(data.reports);
      setPointagesActifs(data.pointagesActifs);
      setSelectedRdv((previous) =>
        previous ? (
          data.rdvs.find((rdv: AtelierRdv) => rdv.id === previous.id) ??
          data.reports.find((report: AtelierReport) => report.rendezVous?.id === previous.id)?.rendezVous ??
          previous
        ) : null
      );
    } catch (error) {
      setDisponibilites(null);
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

  async function synchroniserReports() {
    setSyncing(true);
    setErreur(null);
    try {
      const response = await fetch("/api/sav/rdv", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Impossible de synchroniser les suites du planning.");
      await chargerPlanning();
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible de synchroniser les suites du planning.");
    } finally {
      setSyncing(false);
    }
  }

  const rdvsFiltres = useMemo(() => rdvs.filter((rdv) => (
    !reports.some((report) => report.rendezVous?.id === rdv.id) &&
    (configuration === "TOUS" || rdv.configurationArrivee === configuration) &&
    (!urgencesOnly || rdv.typeIntervention === "URGENCE") &&
    (contrat === "TOUS" || rdv.client.typeContrat === contrat) &&
    (statut === "TOUS" || rdv.statut === statut)
  )), [rdvs, reports, configuration, urgencesOnly, contrat, statut]);
  const reportsFiltres = useMemo(() => reports.filter((report) => {
    const config = report.rendezVous?.configurationArrivee ?? report.camion.longueurType;
    const type = report.rendezVous?.typeIntervention ?? report.pointage?.typeIntervention;
    const reportStatut = report.rendezVous?.statut ?? "EN_COURS_ATELIER";
    return (configuration === "TOUS" || config === configuration) &&
      (!urgencesOnly || type === "URGENCE") &&
      (contrat === "TOUS" || report.camion.client.typeContrat === contrat) &&
      (statut === "TOUS" || reportStatut === statut);
  }), [reports, configuration, urgencesOnly, contrat, statut]);
  const pointagesVisibles = pointagesVisiblesSurDate(pointagesActifs, reports, date, today);
  const pointagesFiltres = pointagesVisibles.filter((pointage) =>
    (configuration === "TOUS" || (pointage.rendezVous?.configurationArrivee ?? pointage.camion.longueurType) === configuration) &&
    (!urgencesOnly || (pointage.rendezVous?.typeIntervention ?? pointage.typeIntervention) === "URGENCE") &&
    (contrat === "TOUS" || pointage.camion.client.typeContrat === contrat) &&
    (statut === "TOUS" || (pointage.rendezVous?.statut ?? "EN_COURS_ATELIER") === statut)
  );

  const dateAujourdhui = Boolean(date && date === today);

  return (
    <div className="space-y-5 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-700">
              {new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            <p className="text-xs text-slate-500">{rdvsFiltres.length} dossier(s) et {reportsFiltres.length} suite(s) affiché(s)</p>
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
            {canManage && <Button type="button" variant="outline" size="sm" onClick={() => void synchroniserReports()} disabled={syncing}>Synchroniser les suites</Button>}
            {showHistoryShortcut && (
              <Link href="/atelier/historique">
                <Button type="button" variant="outline" size="sm">Historique</Button>
              </Link>
            )}
          </div>
        </div>

        <KPICards rdvs={rdvs} reports={reports} pointages={pointagesVisibles} showOngoing={canViewPointage} />
        {!canViewPointage && <p className="text-xs text-slate-600">Les pointages et occupations prolongées ne sont pas affichés. Vérifiez les disponibilités avant toute affectation.</p>}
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

        <DepassementsPlanning pointages={pointagesFiltres} maintenant={maintenant} />

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        {loading && rdvs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">Chargement du planning atelier…</div>
        ) : (
          <PlanningTimeline
            travees={travees}
            zones={zones}
            rdvs={rdvsFiltres}
            reports={reportsFiltres}
            pointagesActifs={dateAujourdhui ? pointagesFiltres : []}
            maintenant={maintenant}
            selectedDate={date}
            onSelectRdv={(rdv) => {
              setSelectedRdv(rdv);
              setModalOpen(true);
            }}
          />
        )}
        <AllocationPanel traveesLibres={disponibilites?.date === date ? disponibilites.travees : null} configuration={configuration} travees={travees.length} zones={zones.length} date={date} isToday={dateAujourdhui} canEstimate={canEstimate} rdvs={rdvs} historique={deriveHistorique}>
          {!canViewPointage && <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
            <h2 className="text-sm font-bold">File d’accueil</h2>
            <div className="mt-2 space-y-2">
              {rdvs.filter((rdv) => rdv.statut === "CONFIRME" || rdv.statut === "ARRIVE").map((rdv) =>
                <button key={rdv.id} type="button" className="block w-full rounded-lg border border-slate-600 px-3 py-2 text-left text-xs hover:bg-slate-700"
                  onClick={() => { setSelectedRdv(rdv); setModalOpen(true); }}>
                  <strong>{rdv.numeroTicket} · {rdv.camion.immatriculation}</strong><span className="ml-2">{rdv.statut === "ARRIVE" ? "Arrivé" : "Attendu"}</span>
                </button>)}
              {loading ? <p className="text-xs text-slate-300">Chargement de la file…</p> : !rdvs.some((rdv) => rdv.statut === "CONFIRME" || rdv.statut === "ARRIVE") && <p className="text-xs text-slate-300">Aucune arrivée en accueil pour cette date.</p>}
            </div>
          </section>}
          {canCreateEmergency && <UrgenceForm onCreated={chargerPlanning} inline />}
          {!canViewPointage && <SuggestionsCreneaux date={date} />}
          {!canViewPointage && <p className="text-xs text-slate-300">N° OR obligatoire avant le démarrage de l’intervention. Les mécaniciens sont des ressources atelier.</p>}
        </AllocationPanel>
        </div>


      <FicheIntervention
        rdv={selectedRdv}
        open={modalOpen}
        mecaniciens={mecaniciens}
        travees={travees}
        rdvs={rdvs}
        onOpenChange={setModalOpen}
        onStatutUpdated={chargerPlanning}
        onAffectationUpdated={chargerPlanning}
        canManage={canManage}
        canMarkArrival={canMarkArrival}
      />
    </div>
  );
}
