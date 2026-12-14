"use client";

import Link from "next/link";
import { CheckCircle2, CalendarPlus, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import type { RdvConfirme } from "../types";

export function StepConfirmation({ rdv }: { rdv: RdvConfirme }) {
  const [copie, setCopie] = useState(false);

  const debut = new Date(rdv.dateDebut);
  const fin = new Date(rdv.dateFin);

  function copierTicket() {
    navigator.clipboard.writeText(rdv.numeroTicket);
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }

  function telechargerICS() {
    const fmt = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//TruckSlot SAV//FR",
      "BEGIN:VEVENT",
      `UID:${rdv.numeroTicket}@truckslot.sav`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(debut)}`,
      `DTEND:${fmt(fin)}`,
      `SUMMARY:RDV Atelier TruckSlot - ${rdv.camion.immatriculation} (${rdv.numeroTicket})`,
      `DESCRIPTION:Intervention : ${TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention}`,
      "LOCATION:Atelier TruckSlot SAV",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RDV-${rdv.numeroTicket}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="border-green-200">
      <CardHeader className="text-center bg-green-50/70 border-b border-green-100 rounded-t-xl">
        <CheckCircle2 className="h-12 w-12 text-[#22c55e] mx-auto mb-2" />
        <CardTitle className="text-2xl text-slate-900">
          Rendez-vous confirmé !
        </CardTitle>
        <p className="text-sm text-slate-600">
          Votre confirmation est enregistrée. Les notifications suivent la configuration de l’atelier.
        </p>
      </CardHeader>

      <CardContent className="pt-6 space-y-6">
        <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-slate-50 border border-slate-200">
          <span className="text-xs uppercase tracking-wider text-slate-500">
            Numéro de ticket SAV
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-3xl font-extrabold text-[#1e3a5f] font-mono">
              {rdv.numeroTicket}
            </span>
            <Button type="button" variant="ghost" size="icon" onClick={copierTicket}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          {copie && (
            <span className="text-xs text-[#22c55e] font-medium mt-1">
              Numéro copié !
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          {rdv.client && (
            <div className="p-3 rounded-lg bg-slate-50">
              <div className="text-xs text-slate-500">Société &amp; chauffeur</div>
              <div className="font-semibold text-slate-900">{rdv.client.raisonSociale}</div>
              <div className="text-slate-600">
                {rdv.client.chauffeurNom || "Chauffeur non renseigné"}
                {rdv.client.chauffeurTel ? ` · ${rdv.client.chauffeurTel}` : ""}
              </div>
            </div>
          )}
          <div className="p-3 rounded-lg bg-slate-50">
            <div className="text-xs text-slate-500">Véhicule</div>
            <div className="font-semibold text-slate-900">
              {rdv.camion.immatriculation} — {rdv.camion.marque} {rdv.camion.modele}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50">
            <div className="text-xs text-slate-500">Date &amp; Heure</div>
            <div className="font-semibold text-slate-900">
              {debut.toLocaleDateString("fr-FR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}{" "}
              à{" "}
              {debut.toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50">
            <div className="text-xs text-slate-500">Intervention</div>
            <div className="font-semibold text-slate-900">
              {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention} ({rdv.dureeMinutes} min) · {rdv.configurationArrivee === "ATTELE" ? "Avec remorque" : "Tracteur seul"}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50">
            <div className="text-xs text-slate-500">Kilométrage &amp; demande</div>
            <div className="font-semibold text-slate-900">{rdv.camion.kilometrage.toLocaleString("fr-FR")} km</div>
            <div className="text-slate-600">{rdv.descriptionPanne}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50">
            <div className="text-xs text-slate-500">Travée &amp; Mécanicien</div>
            <div className="font-semibold text-slate-900">
              {rdv.travee?.nom ?? "À attribuer"} • {rdv.mecanicien?.nom ?? "À attribuer"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center pt-2">
          <Button type="button" variant="default" onClick={telechargerICS}>
            <CalendarPlus className="h-4 w-4" />
            Ajouter à mon agenda (.ics)
          </Button>
          <Link href={`/rdv/${rdv.tokenAnnulation}`}>
            <Button type="button" variant="outline">
              <ExternalLink className="h-4 w-4" />
              Gérer / Annuler mon RDV
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
