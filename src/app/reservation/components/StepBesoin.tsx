"use client";

import { useState } from "react";
import { Wrench, AlertTriangle, Gauge, Camera, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { StepBesoinData } from "../types";

const INTERVENTIONS: Array<{
  id: StepBesoinData["typeIntervention"];
  label: string;
  duree: string;
  desc: string;
}> = [
  { id: "DIAGNOSTIC", label: "Diagnostic", duree: "60 min", desc: "Valise, voyants, contrôle" },
  { id: "REVISION", label: "Révision", duree: "180 min", desc: "Entretien périodique complet" },
  { id: "PANNE_MECANIQUE", label: "Panne mécanique", duree: "240 min", desc: "Réparation moteur, freins..." },
  { id: "URGENCE", label: "Urgence", duree: "120 min", desc: "Véhicule immobilisé / priorité" },
];

interface Props {
  initialData: StepBesoinData;
  kilometrageConnu: number;
  onBack: () => void;
  onNext: (data: StepBesoinData) => void;
}

export function StepBesoin({ initialData, kilometrageConnu, onBack, onNext }: Props) {
  const [form, setForm] = useState<StepBesoinData>(initialData);
  const [erreur, setErreur] = useState<string | null>(null);

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setErreur("Choisissez une image de 2 Mo maximum.");
      e.target.value = "";
      return;
    }
    setErreur(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.descriptionPanne.trim() || form.descriptionPanne.trim().length < 3) {
      setErreur("Veuillez décrire brièvement le problème ou l'intervention demandée.");
      return;
    }
    setErreur(null);
    onNext(form);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[#1e3a5f]">
          <Wrench className="h-5 w-5" />
          2. Besoin &amp; Configuration d&apos;arrivée
        </CardTitle>
        <CardDescription>
          Précisez l&apos;intervention souhaitée et si le camion arrive attelé avec sa remorque.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label>Type d&apos;intervention *</Label>
            <div className="grid sm:grid-cols-2 gap-3">
              {INTERVENTIONS.map((item) => {
                const selected = form.typeIntervention === item.id;
                const isUrgence = item.id === "URGENCE";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setForm({ ...form, typeIntervention: item.id })}
                    className={`text-left p-4 rounded-xl border-2 transition-all ${
                      selected
                        ? isUrgence
                          ? "border-[#f97316] bg-orange-50"
                          : "border-[#1e3a5f] bg-blue-50/50"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        {isUrgence && <AlertTriangle className="h-4 w-4 text-[#f97316]" />}
                        {item.label}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {item.duree}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="km" className="flex items-center gap-1.5">
                <Gauge className="h-4 w-4 text-slate-500" />
                Kilométrage actuel
              </Label>
              <Input
                id="km"
                type="number"
                min={0}
                value={form.kilometrage}
                onChange={(e) =>
                  setForm({ ...form, kilometrage: Number(e.target.value) || 0 })
                }
              />
              {kilometrageConnu > 0 && form.kilometrage < kilometrageConnu && (
                <p className="text-sm text-amber-700" role="status">
                  Le kilométrage saisi est inférieur au dernier relevé connu ({kilometrageConnu.toLocaleString("fr-FR")} km). Vérifiez-le avant de continuer.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Configuration à l&apos;arrivée *</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["SOLO", "ATTELE"] as const).map((cfg) => {
                  const active = form.configurationArrivee === cfg;
                  return (
                    <button
                      key={cfg}
                      type="button"
                      onClick={() => setForm({ ...form, configurationArrivee: cfg })}
                      className={`h-10 rounded-lg border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? "border-[#1e3a5f] bg-[#1e3a5f] text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Truck className="h-4 w-4" />
                      {cfg === "SOLO" ? "Tracteur seul" : "Avec remorque"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="desc">Description du problème / travaux *</Label>
            <Textarea
              id="desc"
              placeholder="Ex : Voyant moteur orange allumé, perte de puissance en côte..."
              value={form.descriptionPanne}
              onChange={(e) => setForm({ ...form, descriptionPanne: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="photo" className="flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-slate-500" />
              Photo du défaut ou tableau de bord (optionnel)
            </Label>
            <Input
              id="photo"
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="cursor-pointer"
            />
            {form.photoUrl && (
              <img
                src={form.photoUrl}
                alt="Aperçu défaut"
                className="mt-2 h-32 rounded-lg object-cover border border-slate-200"
              />
            )}
          </div>

          {erreur && <p className="text-sm text-red-600 font-medium">{erreur}</p>}

          <div className="flex justify-between gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onBack}>
              Retour
            </Button>
            <Button type="submit" size="lg">
              Voir les créneaux disponibles
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
