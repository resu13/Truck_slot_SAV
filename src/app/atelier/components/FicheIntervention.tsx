"use client";

import { useState } from "react";
import Link from "next/link";
import { Truck, Wrench, User, FileText } from "lucide-react";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import { StatutBadge } from "./StatutBadge";
import type { AtelierRdv } from "../types";

export function FicheIntervention({
  rdv,
  open,
  onOpenChange,
  onStatutUpdated,
}: {
  rdv: AtelierRdv | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStatutUpdated: () => void;
}) {
  const [loading, setLoading] = useState(false);

  if (!rdv) return null;

  async function changerStatut(nouveauStatut: string) {
    if (!rdv) return;
    setLoading(true);
    try {
      const res = await fetch("/api/atelier/statut", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdvId: rdv.id, nouveauStatut }),
      });
      if (res.ok) {
        onStatutUpdated();
        onOpenChange(false);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-3">
          <DialogTitle className="text-2xl font-mono text-[#1e3a5f]">
            {rdv.camion.immatriculation}
          </DialogTitle>
          <StatutBadge statut={rdv.statut} />
        </div>
        <p className="text-xs text-slate-500">
          Ticket {rdv.numeroTicket} • {rdv.client.raisonSociale}
        </p>
      </DialogHeader>

      <DialogContent className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div className="flex items-start gap-2">
            <Truck className="h-4 w-4 text-[#1e3a5f] mt-0.5" />
            <div>
              <div className="font-semibold">
                {rdv.camion.marque} {rdv.camion.modele}
              </div>
              <div className="text-xs text-slate-500">
                {rdv.camion.kilometrage.toLocaleString("fr-FR")} km •{" "}
                {rdv.configurationArrivee}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <User className="h-4 w-4 text-[#1e3a5f] mt-0.5" />
            <div>
              <div className="font-semibold">
                {rdv.mecanicien?.nom ?? "Non assigné"}
              </div>
              <div className="text-xs text-slate-500">
                {rdv.travee?.nom ?? "Travée non assignée"}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#1e3a5f]">
            <Wrench className="h-4 w-4" />
            {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ??
              rdv.typeIntervention}{" "}
            ({rdv.dureeMinutes} min)
          </div>
          <p className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-wrap">
            {rdv.descriptionPanne}
          </p>
        </div>

        {rdv.photoUrl && (
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1">
              Photo jointe par le chauffeur :
            </p>
            <img
              src={rdv.photoUrl}
              alt="Photo panne"
              className="max-h-48 rounded-lg border border-slate-200 object-cover"
            />
          </div>
        )}
      </DialogContent>

      <DialogFooter>
        {(rdv.statut === "PRET_RETRAIT" || rdv.statut === "CLOTURE") && (
          <Link href={`/rdv/${rdv.tokenAnnulation}/bon-sortie`} target="_blank">
            <Button type="button" variant="outline">
              <FileText className="h-4 w-4" />
              Bon de sortie
            </Button>
          </Link>
        )}

        {rdv.statut === "CONFIRME" && (
          <Button
            type="button"
            disabled={loading}
            onClick={() => changerStatut("ARRIVE")}
          >
            🚛 Marquer Arrivé à l&apos;atelier
          </Button>
        )}

        {rdv.statut === "ARRIVE" && (
          <Button
            type="button"
            variant="orange"
            disabled={loading}
            onClick={() => changerStatut("EN_COURS")}
          >
            🔧 Démarrer l&apos;intervention
          </Button>
        )}

        {rdv.statut === "EN_COURS" && (
          <Button
            type="button"
            variant="green"
            disabled={loading}
            onClick={() => changerStatut("PRET_RETRAIT")}
          >
            ✅ Camion Prêt (Notifier client)
          </Button>
        )}

        {rdv.statut === "PRET_RETRAIT" && (
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => changerStatut("CLOTURE")}
          >
            🏁 Clôturer le dossier
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}
