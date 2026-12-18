"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clipboard, FileText, Truck, User, Wrench } from "lucide-react";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import { StatutBadge } from "./StatutBadge";
import type { AtelierMecanicien, AtelierRdv, AtelierTravee } from "../types";

function isOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function FicheIntervention({
  rdv,
  open,
  mecaniciens,
  travees,
  rdvs,
  onOpenChange,
  onStatutUpdated,
  onAffectationUpdated,
  canManage,
  canMarkArrival,
}: {
  rdv: AtelierRdv | null;
  open: boolean;
  mecaniciens: AtelierMecanicien[];
  travees: AtelierTravee[];
  rdvs: Pick<AtelierRdv, "id" | "mecanicienId" | "statut" | "dateDebut" | "dateFin">[];
  onOpenChange: (open: boolean) => void;
  onStatutUpdated: () => void;
  onAffectationUpdated: () => void;
  canManage: boolean;
  canMarkArrival: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [vinCopie, setVinCopie] = useState(false);
  const [clotureConfirmee, setClotureConfirmee] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [numeroBonCommande, setNumeroBonCommande] = useState("");

  useEffect(() => {
    setErreur(null);
    setVinCopie(false);
    setClotureConfirmee(false);
    setNumeroBonCommande(rdv?.numeroBonCommande ?? "");
  }, [rdv?.id, rdv?.numeroBonCommande]);

  useEffect(() => {
    const dossier = rdv;
    if (!open || !dossier) {
      setPhotoUrl(null);
      return;
    }
    const rdvId = dossier.id;
    let active = true;
    async function chargerPhoto() {
      try {
        const res = await fetch(`/api/sav/rdv/photo/${rdvId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Chargement de la photo impossible.");
        if (active) setPhotoUrl(data.photoUrl ?? null);
      } catch (error) {
        if (active) setErreur(error instanceof Error ? error.message : "Chargement de la photo impossible.");
      }
    }
    chargerPhoto();
    return () => { active = false; };
  }, [open, rdv?.id]);

  const techniciensDisponibles = useMemo(() => {
    if (!rdv) return [];
    const start = new Date(rdv.dateDebut).getTime();
    const end = new Date(rdv.dateFin).getTime();
    return mecaniciens.filter((technicien) =>
      technicien.estActif &&
      technicien.estDisponible &&
      (technicien.id === rdv.mecanicienId ||
        (!rdvs.some((other) =>
          other.id !== rdv.id &&
          other.mecanicienId === technicien.id &&
          other.statut !== "ANNULE" &&
          other.statut !== "CLOTURE" &&
          isOverlap(
            start,
            end,
            new Date(other.dateDebut).getTime(),
            new Date(other.dateFin).getTime()
          )
        ) &&
        !technicien.indisponibilites?.some((absence) =>
          isOverlap(
            start,
            end,
            new Date(absence.dateDebut).getTime(),
            new Date(absence.dateFin).getTime()
          )
        )))
    );
  }, [mecaniciens, rdv, rdvs]);

  if (!rdv) return null;

  async function changerStatut(nouveauStatut: string) {
    if (!rdv) return;
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/sav/rdv/statut", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId: rdv.id, nouveauStatut }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de modifier le statut.");
      onStatutUpdated();
      if (nouveauStatut === "CLOTURE") {
        setClotureConfirmee(true);
      } else {
        onOpenChange(false);
      }
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Erreur lors de la mise à jour.");
    } finally {
      setLoading(false);
    }
  }

  async function affecterTechnicien(mecanicienId: string) {
    if (!rdv) return;
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/sav/rdv/affectation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId: rdv.id, mecanicienId: mecanicienId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Affectation impossible.");
      onAffectationUpdated();
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Erreur lors de l'affectation.");
    } finally {
      setLoading(false);
    }
  }

  async function affecterTravee(traveeId: string) {
    if (!rdv || !traveeId || traveeId === rdv.traveeId) return;
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/sav/rdv/affectation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId: rdv.id, traveeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Affectation de la travée impossible.");
      onAffectationUpdated();
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Erreur lors de l'affectation de la travée.");
    } finally {
      setLoading(false);
    }
  }

  async function copierVin() {
    if (!rdv?.camion.vin) return;
    try {
      await navigator.clipboard.writeText(rdv.camion.vin);
      setVinCopie(true);
      window.setTimeout(() => setVinCopie(false), 1800);
    } catch {
      setErreur("Copie du VIN impossible dans ce navigateur.");
    }
  }

  async function enregistrerNumeroOR() {
    if (!rdv) return;
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/sav/rdv/numero-or", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId: rdv.id, numeroBonCommande }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible d'enregistrer le numéro OR.");
      setNumeroBonCommande(data.rdv.numeroBonCommande ?? "");
      onAffectationUpdated();
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible d'enregistrer le numéro OR.");
    } finally {
      setLoading(false);
    }
  }

  const estTerminal = rdv.statut === "CLOTURE" || rdv.statut === "ANNULE";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-3">
          <DialogTitle className="text-2xl font-mono text-[#1e3a5f]">
            {rdv.numeroTicket}
          </DialogTitle>
          <StatutBadge statut={rdv.statut} />
        </div>
        <p className="text-sm text-slate-500">
          {rdv.camion.immatriculation} · {rdv.camion.marque} {rdv.camion.modele} · {rdv.client.raisonSociale}
        </p>
      </DialogHeader>

      <DialogContent className="max-h-[75vh] space-y-5 overflow-y-auto text-sm">
        <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#1e3a5f]">
            <Truck className="h-4 w-4" /> Véhicule &amp; dossier
          </h3>
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            <div><dt className="text-xs text-slate-500">Immatriculation</dt><dd className="font-semibold">{rdv.camion.immatriculation}</dd></div>
            <div><dt className="text-xs text-slate-500">Gamme / modèle</dt><dd className="font-semibold">{rdv.camion.marque} {rdv.camion.modele}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">VIN</dt>
              <dd className="flex flex-wrap items-center gap-2 font-mono font-semibold">
                {rdv.camion.vin || "Non renseigné"}
                {rdv.camion.vin && (
                  <Button type="button" size="sm" variant="outline" onClick={copierVin} disabled={loading}>
                    <Clipboard className="h-3.5 w-3.5" /> {vinCopie ? "Copié" : "Copier le VIN"}
                  </Button>
                )}
              </dd>
            </div>
            <div><dt className="text-xs text-slate-500">Kilométrage</dt><dd className="font-semibold">{(rdv.kilometrageAuRdv ?? rdv.camion.kilometrage).toLocaleString("fr-FR")} km</dd></div>
            <div><dt className="text-xs text-slate-500">Configuration</dt><dd className="font-semibold">{rdv.configurationArrivee === "ATTELE" ? "ATTELE · ensemble routier" : "SOLO · tracteur seul"}</dd></div>
            <div><dt className="text-xs text-slate-500">Société</dt><dd className="font-semibold">{rdv.client.raisonSociale}</dd></div>
            <div><dt className="text-xs text-slate-500">ICE</dt><dd className="font-semibold">{rdv.client.ice || "Non renseigné"}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">N° OR / bon de commande</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                {canManage ? (
                  <>
                    <Input
                      aria-label="Numéro OR / bon de commande"
                      value={numeroBonCommande}
                      maxLength={100}
                      placeholder="Saisir le numéro OR"
                      disabled={loading}
                      onChange={(event) => setNumeroBonCommande(event.target.value)}
                      className="max-w-xs"
                    />
                    <Button type="button" size="sm" variant="outline" disabled={loading || numeroBonCommande.trim() === (rdv.numeroBonCommande ?? "")} onClick={() => void enregistrerNumeroOR()}>
                      Enregistrer
                    </Button>
                  </>
                ) : (
                  <span className="font-semibold">{rdv.numeroBonCommande || "Non renseigné"}</span>
                )}
              </dd>
            </div>
            <div><dt className="text-xs text-slate-500">Prise en charge</dt><dd className="font-semibold">{rdv.client.typeContrat.replaceAll("_", " ")}</dd></div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 p-4">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-[#1e3a5f]">
            <User className="h-4 w-4" /> Contacts
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Gestionnaire</p>
              <p className="font-semibold">{rdv.client.gestionnaireNom}</p>
              <p className="text-slate-600">{rdv.client.gestionnaireTel}</p>
              <p className="break-all text-slate-600">{rdv.client.gestionnaireEmail}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Chauffeur</p>
              <p className="font-semibold">{rdv.client.chauffeurNom || "Non renseigné"}</p>
              <p className="text-slate-600">{rdv.client.chauffeurTel || "Téléphone non renseigné"}</p>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-bold text-[#1e3a5f]">
            <Wrench className="h-4 w-4" />
            {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention} · {rdv.dureeMinutes} min
          </h3>
          <p className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-700">
            {rdv.descriptionPanne}
          </p>
        </section>

        {photoUrl && (
          <div>
            <p className="mb-1 text-xs font-medium text-slate-500">Photo jointe</p>
            <img src={photoUrl} alt="Photo du défaut signalé" className="max-h-48 rounded-lg border border-slate-200 object-cover" />
          </div>
        )}

        <section className="rounded-lg border border-blue-200 bg-blue-50/60 p-4">
          <div className="mb-4">
            {canManage && rdv.statut === "ARRIVE" ? (
              <>
                <label htmlFor="travee" className="mb-2 block font-semibold text-[#1e3a5f]">
                  Travée affectée
                </label>
                <Select id="travee" value={rdv.traveeId ?? ""} disabled={loading}
                  onChange={(event) => affecterTravee(event.target.value)}>
                  <option value="" disabled>Choisir une travée</option>
                  {rdv.travee && !travees.some((travee) => travee.id === rdv.traveeId) && (
                    <option value={rdv.travee.id}>{rdv.travee.nom} · affectation actuelle</option>
                  )}
                  {travees.filter((travee) =>
                    travee.id === rdv.traveeId || rdv.configurationArrivee !== "ATTELE" || travee.accepteAttele
                  ).map((travee) => (
                    <option key={travee.id} value={travee.id}>{travee.nom}</option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Choisissez une autre travée si celle prévue est occupée. Sa disponibilité est vérifiée à l&apos;enregistrement.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-500">Travée affectée</p>
                <p className="font-semibold text-[#1e3a5f]">{rdv.travee?.nom || "Aucune travée affectée"}</p>
              </>
            )}
          </div>
          {canManage ? (
            <>
              <label htmlFor="technicien" className="mb-2 block font-semibold text-[#1e3a5f]">
                Technicien affecté
              </label>
              <Select
                id="technicien"
                value={rdv.mecanicienId ?? ""}
                disabled={loading || estTerminal}
                onChange={(event) => affecterTechnicien(event.target.value)}
              >
                <option value="">À affecter</option>
                {rdv.mecanicien && !techniciensDisponibles.some((technicien) => technicien.id === rdv.mecanicienId) && (
                  <option value={rdv.mecanicien.id}>{rdv.mecanicien.nom} · affectation actuelle</option>
                )}
                {techniciensDisponibles.map((technicien) => (
                  <option key={technicien.id} value={technicien.id}>
                    {technicien.nom} · {technicien.specialite.replaceAll("_", " ")}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-slate-500">
                La disponibilité est revérifiée par le serveur pour tout le créneau.
              </p>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-500">Technicien affecté</p>
              <p className="font-semibold text-[#1e3a5f]">{rdv.mecanicien?.nom || "Aucun technicien affecté"}</p>
            </>
          )}
        </section>

        {erreur && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erreur}</p>}

        {clotureConfirmee && rdv.tokenAnnulation && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4">
            <p className="font-bold text-green-900">Dossier clôturé · fiche de sortie disponible</p>
            <p className="mt-1 text-sm text-green-800">Ouvrez le récapitulatif pour l’imprimer ou l’enregistrer en PDF.</p>
            <Link href={`/rdv/${rdv.tokenAnnulation}/bon-sortie`} target="_blank" className="mt-3 inline-block">
              <Button type="button" variant="green"><FileText className="h-4 w-4" /> Ouvrir la fiche imprimable</Button>
            </Link>
          </div>
        )}
      </DialogContent>

      <DialogFooter className="flex-wrap">
        {canMarkArrival && rdv.statut === "CONFIRME" && (
          <Button type="button" disabled={loading} onClick={() => changerStatut("ARRIVE")}>
            🚛 Marquer arrivé
          </Button>
        )}
        {canManage && rdv.statut === "ARRIVE" && (
          <Button type="button" variant="orange" disabled={loading} onClick={() => changerStatut("EN_COURS")}>
            🔧 Démarrer l&apos;intervention
          </Button>
        )}
        {canManage && rdv.statut === "EN_COURS" && (
          <Button type="button" variant="green" disabled={loading} onClick={() => changerStatut("PRET_RETRAIT")}>
            ✅ Camion prêt · notifier client
          </Button>
        )}
        {canManage && rdv.statut === "TERMINE_ATELIER" && (
          <Button type="button" variant="green" disabled={loading} onClick={() => changerStatut("PRET_RETRAIT")}>
            ✅ Camion prêt · notifier client
          </Button>
        )}
        {canManage && rdv.statut === "PRET_RETRAIT" && (
          <Button type="button" variant="secondary" disabled={loading} onClick={() => changerStatut("CLOTURE")}>
            🏁 Clôturer le dossier
          </Button>
        )}
        {canManage && !estTerminal && rdv.statut !== "EN_COURS_ATELIER" && rdv.statut !== "TERMINE_ATELIER" && (
          <Button type="button" variant="destructive" disabled={loading} onClick={() => changerStatut("ANNULE")}>
            Annuler le rendez-vous
          </Button>
        )}
        {(rdv.statut === "PRET_RETRAIT" || rdv.statut === "CLOTURE") && rdv.tokenAnnulation && (
          <Link href={`/rdv/${rdv.tokenAnnulation}/bon-sortie`} target="_blank">
            <Button type="button" variant="outline"><FileText className="h-4 w-4" /> Bon de sortie</Button>
          </Link>
        )}
      </DialogFooter>
    </Dialog>
  );
}
