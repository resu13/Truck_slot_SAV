"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ClipboardList, RefreshCw, Settings2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { KPICards } from "./components/KPICards";
import { PlanningTimeline } from "./components/PlanningTimeline";
import { FicheIntervention } from "./components/FicheIntervention";
import { UrgenceForm } from "./components/UrgenceForm";
import type { AtelierMecanicien, AtelierRdv, AtelierTravee } from "./types";
import { LogoutButton } from "./LogoutButton";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";
import {
  ATELIER_ROLE_LABELS,
  hasAtelierManagementAccess,
  type AtelierRole,
} from "@/lib/auth/atelier-role";

type FiltreStatut = "TOUS" | "CONFIRME" | "ARRIVE" | "EN_COURS" | "PRET_RETRAIT" | "CLOTURE" | "ANNULE";
type FiltreContrat = "TOUS" | "GARANTIE_CONSTRUCTEUR" | "CONTRAT_SERVICECARE" | "HORS_GARANTIE";

function getLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AtelierDashboardPage({
  userName,
  userRole,
}: {
  userName: string;
  userRole: AtelierRole;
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
      const res = await fetch(`/api/atelier/rdv-jour?date=${encodeURIComponent(date)}`, { cache: "no-store" });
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
    <div className="min-h-screen bg-[#f8fafc] pb-24">
      <header className="bg-[#1e3a5f] px-4 py-4 text-white shadow-sm">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 font-bold text-lg">
              <CompanyLogo />
              <span>TruckSlot · Planning Atelier MAN</span>
            </Link>
            <span className="hidden rounded bg-white/15 px-2 py-0.5 text-xs text-slate-200 sm:inline-block">
              {userName} · {ATELIER_ROLE_LABELS[userRole]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={dateAujourdhui ? "secondary" : "ghost"}
              className={!dateAujourdhui ? "text-white hover:bg-white/10 hover:text-white" : ""}
              onClick={() => setDate(today || getLocalDate(new Date()))}
            >
              Aujourd&apos;hui
            </Button>
            <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1">
              <CalendarDays className="h-4 w-4 text-slate-200" />
              <Input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                aria-label="Date du planning"
                className="h-8 w-auto border-none bg-transparent text-sm text-white focus-visible:ring-0"
              />
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={chargerPlanning} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Actualiser
            </Button>
            <Link href="/atelier/historique">
              <Button type="button" variant="secondary" size="sm">
                <ClipboardList className="h-4 w-4" />
                Historique
              </Button>
            </Link>
            {hasAtelierManagementAccess(userRole) && (
              <>
                <Link href="/atelier/enquetes">
                  <Button type="button" variant="secondary" size="sm">Enquêtes</Button>
                </Link>
                <Link href="/atelier/parametres">
                  <Button type="button" variant="secondary" size="sm">
                    <Settings2 className="h-4 w-4" />
                    Paramètres
                  </Button>
                </Link>
              </>
            )}
            <LogoutButton />
            <Link href="/">
              <Button type="button" variant="ghost" size="icon" aria-label="Retour accueil" className="text-white hover:bg-white/10 hover:text-white">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Pilotage après-vente poids lourds</p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#1e3a5f]">
              Planning atelier · {new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </h1>
          </div>
          <p className="text-sm text-slate-500">{rdvsFiltres.length} dossier(s) affiché(s)</p>
        </div>

        <KPICards rdvs={rdvs} travees={travees} date={date} />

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
      </main>

      <FicheIntervention
        rdv={selectedRdv}
        open={modalOpen}
        mecaniciens={mecaniciens}
        rdvs={rdvs}
        onOpenChange={setModalOpen}
        onStatutUpdated={chargerPlanning}
        onAffectationUpdated={chargerPlanning}
      />
      <UrgenceForm onCreated={chargerPlanning} />
    </div>
  );
}
