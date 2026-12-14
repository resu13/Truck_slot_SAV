"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock3,
  FileText,
  MapPin,
  Truck,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DELAI_MIN_RESERVATION_HEURES,
  STATUTS_LABELS,
  TYPES_INTERVENTION_LABELS,
} from "@/lib/constants";
import { annulerRdvClient, chargerCreneauxRdv, replanifierRdvClient } from "./actions";
import { SatisfactionSurvey } from "./SatisfactionSurvey";
import type { CreneauClient, RdvDetails } from "./types";

const ETAPES = [
  { statut: "CONFIRME", label: "Confirmé" },
  { statut: "ARRIVE", label: "Arrivé" },
  { statut: "EN_COURS", label: "En cours" },
  { statut: "PRET_RETRAIT", label: "Prêt au retrait" },
  { statut: "CLOTURE", label: "Clôturé" },
];

const CONTRATS: Record<string, string> = {
  GARANTIE_CONSTRUCTEUR: "Garantie constructeur",
  CONTRAT_SERVICECARE: "Contrat ServiceCare",
  HORS_GARANTIE: "Hors garantie",
};

function dateLocale(date: Date): string {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, "0");
  const jour = String(date.getDate()).padStart(2, "0");
  return `${annee}-${mois}-${jour}`;
}

function dateFormatee(value: string): string {
  return new Date(value).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function heureFormatee(value: string): string {
  return new Date(value).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function GestionRdvClient({
  token,
  initialRdv,
  atelierAdresse,
}: {
  token: string;
  initialRdv: RdvDetails;
  atelierAdresse: string;
}) {
  const [rdv, setRdv] = useState(initialRdv);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [modifierOuvert, setModifierOuvert] = useState(false);
  const [confirmationAnnulation, setConfirmationAnnulation] = useState(false);
  const [dateModification, setDateModification] = useState("");
  const [creneaux, setCreneaux] = useState<CreneauClient[]>([]);
  const [creneauSelectionne, setCreneauSelectionne] = useState<CreneauClient | null>(null);
  const [chargementCreneaux, setChargementCreneaux] = useState(false);
  const [actionEnCours, setActionEnCours] = useState<"annulation" | "modification" | null>(null);

  useEffect(() => {
    if (!modifierOuvert || !dateModification) return;
    let active = true;
    setChargementCreneaux(true);
    setCreneauSelectionne(null);
    setErreur(null);

    chargerCreneauxRdv(token, dateModification).then((result) => {
      if (!active) return;
      if (result.ok) {
        setCreneaux(result.data);
      } else {
        setCreneaux([]);
        setErreur(result.error);
      }
      setChargementCreneaux(false);
    }).catch(() => {
      if (active) {
        setCreneaux([]);
        setErreur("Chargement des disponibilités impossible.");
        setChargementCreneaux(false);
      }
    });

    return () => { active = false; };
  }, [modifierOuvert, dateModification, token]);

  const dateDebut = new Date(rdv.dateDebut);
  const dateFin = new Date(rdv.dateFin);
  const heuresAvantRdv = dateDebut.getTime() - Date.now();
  const peutGerer =
    rdv.statut === "CONFIRME" &&
    heuresAvantRdv >= DELAI_MIN_RESERVATION_HEURES * 60 * 60 * 1000;
  const statutProgression =
    rdv.statut === "EN_COURS_ATELIER" || rdv.statut === "TERMINE_ATELIER"
      ? "EN_COURS"
      : rdv.statut;
  const etapeActive = ETAPES.findIndex((etape) => etape.statut === statutProgression);

  async function handleAnnuler() {
    setActionEnCours("annulation");
    setErreur(null);
    const result = await annulerRdvClient(token);
    if (!result.ok) {
      setErreur(result.error);
    } else {
      setRdv(result.data);
      setMessage("Votre rendez-vous a bien été annulé. La demande de notification a été déclenchée pour le gestionnaire et le chauffeur.");
      setConfirmationAnnulation(false);
    }
    setActionEnCours(null);
  }

  async function handleReplanifier() {
    if (!creneauSelectionne) return;
    setActionEnCours("modification");
    setErreur(null);
    const result = await replanifierRdvClient(token, creneauSelectionne);
    if (!result.ok) {
      setErreur(result.error);
    } else {
      setRdv(result.data);
      setMessage("Votre rendez-vous a bien été replanifié. Une nouvelle confirmation a été envoyée.");
      setModifierOuvert(false);
      setCreneauSelectionne(null);
    }
    setActionEnCours(null);
  }

  return (
    <div className="bg-[#f8fafc] px-4 py-8 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardHeader className="border-b border-slate-100">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardDescription>Suivi de votre dossier SAV MAN</CardDescription>
                <CardTitle className="mt-1 font-mono text-2xl text-[#1e3a5f] sm:text-3xl">
                  {rdv.numeroTicket}
                </CardTitle>
              </div>
              <Badge
                variant={
                  rdv.statut === "PRET_RETRAIT" || rdv.statut === "CLOTURE"
                    ? "success"
                    : rdv.statut === "ANNULE"
                      ? "destructive"
                      : "default"
                }
              >
                {STATUTS_LABELS[rdv.statut] ?? rdv.statut}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            {rdv.statut === "ANNULE" ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
                Ce rendez-vous a été annulé.
              </div>
            ) : (
              <section aria-label="Progression du rendez-vous">
                <ol className="grid grid-cols-5 gap-1">
                  {ETAPES.map((etape, index) => {
                    const complete = etapeActive >= index;
                    const current = statutProgression === etape.statut;
                    return (
                      <li key={etape.statut} className="min-w-0 text-center">
                        <div className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                          complete ? "border-[#1e3a5f] bg-[#1e3a5f] text-white" : "border-slate-300 bg-white text-slate-400"
                        }`}>
                          {complete && !current ? <Check className="h-4 w-4" /> : index + 1}
                        </div>
                        <p className={`mt-2 text-[10px] leading-tight sm:text-xs ${current ? "font-bold text-[#1e3a5f]" : complete ? "text-slate-700" : "text-slate-400"}`}>
                          {etape.label}
                        </p>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${etapeActive < 0 ? 0 : (etapeActive / (ETAPES.length - 1)) * 100}%` }}
                  />
                </div>
              </section>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#1e3a5f]" />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{rdv.camion.immatriculation}</p>
                  <p className="text-sm text-slate-600">{rdv.camion.marque} {rdv.camion.modele}</p>
                  <p className="text-xs text-slate-500">{rdv.client.raisonSociale}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
                <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-[#1e3a5f]" />
                <div>
                  <p className="font-bold capitalize text-slate-900">{dateFormatee(rdv.dateDebut)}</p>
                  <p className="text-sm text-slate-600">
                    {heureFormatee(rdv.dateDebut)} – {heureFormatee(rdv.dateFin)} · {rdv.dureeMinutes} min
                  </p>
                  {rdv.travee && <p className="text-xs text-slate-500">{rdv.travee.nom}</p>}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">VIN complet</p>
                {rdv.camion.vin ? (
                  <>
                    <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-900">{rdv.camion.vin}</p>
                    <p className={`mt-1 text-xs ${rdv.camion.vin.length === 17 ? "text-emerald-700" : "text-amber-700"}`}>
                      {rdv.camion.vin.length}/17 caractères
                    </p>
                  </>
                ) : <p className="mt-1 text-sm text-slate-500">Non renseigné</p>}
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prise en charge</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{CONTRATS[rdv.client.typeContrat] ?? rdv.client.typeContrat}</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Configuration d&apos;arrivée</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {rdv.configurationArrivee === "ATTELE" ? "Avec remorque · ATTELE" : "Tracteur seul · SOLO"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1e3a5f]">
                <Wrench className="h-4 w-4" />
                {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention}
                <span className="font-normal text-slate-500">· {rdv.dureeMinutes} min</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{rdv.descriptionPanne}</p>
              {rdv.mecanicien && <p className="mt-2 text-xs text-slate-500">Technicien affecté : {rdv.mecanicien.nom}</p>}
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1e3a5f]" />
              <div>
                <p className="text-sm font-bold text-slate-900">Atelier MAN</p>
                <p className="text-sm text-slate-700">{atelierAdresse}</p>
              </div>
            </div>

            {message && (
              <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                {message}
              </div>
            )}
            {erreur && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {erreur}
              </div>
            )}

            {rdv.statut === "CONFIRME" && peutGerer && (
              <section className="space-y-4 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setDateModification(dateLocale(dateDebut));
                      setModifierOuvert((open) => !open);
                      setConfirmationAnnulation(false);
                      setErreur(null);
                    }}
                  >
                    <Calendar className="h-4 w-4" />
                    {modifierOuvert ? "Fermer le report" : "Reporter le rendez-vous"}
                  </Button>
                  {!confirmationAnnulation ? (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => {
                        setConfirmationAnnulation(true);
                        setModifierOuvert(false);
                        setErreur(null);
                      }}
                    >
                      Annuler le rendez-vous
                    </Button>
                  ) : null}
                </div>

                {confirmationAnnulation && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="font-semibold text-red-900">Confirmez-vous l&apos;annulation du ticket {rdv.numeroTicket} ?</p>
                    <p className="mt-1 text-sm text-red-800">Le créneau sera libéré et une demande de notification sera déclenchée pour le gestionnaire et le chauffeur.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button type="button" variant="destructive" onClick={handleAnnuler} disabled={actionEnCours !== null}>
                        {actionEnCours === "annulation" ? "Annulation…" : "Oui, annuler"}
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setConfirmationAnnulation(false)} disabled={actionEnCours !== null}>
                        Conserver le rendez-vous
                      </Button>
                    </div>
                  </div>
                )}

                {modifierOuvert && (
                  <div className="space-y-4 rounded-xl border border-slate-200 p-4">
                    <div>
                      <h2 className="font-semibold text-[#1e3a5f]">Choisir un nouveau créneau</h2>
                      <p className="text-sm text-slate-600">Les disponibilités tiennent compte de la durée, de la configuration et de la capacité réelle de l&apos;atelier.</p>
                    </div>
                    <Input
                      type="date"
                      min={dateLocale(new Date())}
                      value={dateModification}
                      onChange={(event) => setDateModification(event.target.value)}
                      aria-label="Nouvelle date du rendez-vous"
                    />
                    {chargementCreneaux ? (
                      <p className="text-sm text-slate-500">Recherche des créneaux disponibles…</p>
                    ) : creneaux.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {creneaux.map((creneau) => {
                          const selected = creneauSelectionne?.dateDebut === creneau.dateDebut;
                          return (
                            <button
                              key={`${creneau.dateDebut}-${creneau.traveeId}`}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setCreneauSelectionne(creneau)}
                              className={`rounded-lg border p-3 text-left text-sm transition-colors ${selected ? "border-[#1e3a5f] bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-400"}`}
                            >
                              <span className="flex items-center justify-between font-semibold">
                                {heureFormatee(creneau.dateDebut)}
                                {selected && <Check className="h-4 w-4 text-emerald-600" />}
                              </span>
                              <span className="mt-1 block text-slate-600">{creneau.traveeNom} · {creneau.mecanicienNom}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : dateModification ? (
                      <p className="text-sm text-slate-600">Aucun créneau disponible à cette date.</p>
                    ) : null}
                    <Button type="button" onClick={handleReplanifier} disabled={!creneauSelectionne || actionEnCours !== null}>
                      {actionEnCours === "modification" ? "Modification…" : "Confirmer le nouveau créneau"}
                    </Button>
                  </div>
                )}
              </section>
            )}

            {rdv.statut === "CONFIRME" && !peutGerer && (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                {dateDebut.getTime() <= Date.now()
                  ? "La date de début est passée : le report et l’annulation en ligne ne sont plus disponibles. Contactez l’atelier."
                  : `Le report et l’annulation sont disponibles jusqu’à ${DELAI_MIN_RESERVATION_HEURES} heures avant le rendez-vous. Contactez l’atelier pour toute modification tardive.`}
              </p>
            )}

            {(rdv.statut === "PRET_RETRAIT" || rdv.statut === "CLOTURE") && (
              <>
                <Link href={`/rdv/${rdv.tokenAnnulation}/bon-sortie`}>
                  <Button type="button">
                    <FileText className="h-4 w-4" />
                    Voir / imprimer le bon de sortie
                  </Button>
                </Link>
                <SatisfactionSurvey token={token} initialSurvey={rdv.enqueteSatisfaction} />
              </>
            )}

            {rdv.statut === "CONFIRME" && peutGerer && (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <Clock3 className="h-4 w-4" />
                Le report et l&apos;annulation sont possibles jusqu&apos;à {DELAI_MIN_RESERVATION_HEURES} heures avant le rendez-vous.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
