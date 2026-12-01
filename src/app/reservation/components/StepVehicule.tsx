"use client";

import { useEffect, useState } from "react";
import { Search, ShieldCheck, CheckCircle2, Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { StepVehiculeData } from "../types";

interface Props {
  initialData: StepVehiculeData;
  onNext: (data: StepVehiculeData) => void;
}

export function StepVehicule({ initialData, onNext }: Props) {
  const [form, setForm] = useState<StepVehiculeData>(initialData);
  const [searching, setSearching] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurRecherche, setErreurRecherche] = useState<string | null>(null);

  useEffect(() => {
    const immat = form.immatriculation.trim();
    if (immat.length < 4) {
      setSearchedOnce(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setErreurRecherche(null);
      try {
        const res = await fetch(`/api/camion/${encodeURIComponent(immat)}`);
        if (!res.ok) throw new Error("Échec de la recherche");
        const data = await res.json();
        setSearchedOnce(true);

        if (data.found && data.camion && data.client) {
          setForm((prev) => ({
            ...prev,
            found: true,
            camionId: data.camion.id,
            clientId: data.client.id,
            immatriculation: data.camion.immatriculation,
            vin: data.camion.vin ?? "",
            marque: data.camion.marque,
            modele: data.camion.modele,
            kilometrage: data.camion.kilometrage,
            longueurType: data.camion.longueurType,
            raisonSociale: data.client.raisonSociale,
            ice: data.client.ice ?? "",
            typeContrat: data.client.typeContrat,
            gestionnaireNom: data.client.gestionnaireNom,
            gestionnaireEmail: data.client.gestionnaireEmail,
            gestionnaireTel: data.client.gestionnaireTel,
            chauffeurNom: data.client.chauffeurNom ?? "",
            chauffeurTel: data.client.chauffeurTel ?? "",
          }));
        } else {
          setForm((prev) => ({
            ...prev,
            found: false,
            camionId: undefined,
            clientId: undefined,
            typeContrat: "HORS_GARANTIE",
          }));
        }
      } catch {
        setErreurRecherche("La recherche du véhicule a échoué. Vérifiez votre connexion et réessayez.");
      } finally {
        setSearching(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [form.immatriculation]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searching || erreurRecherche) {
      setErreur("Attendez la fin de la recherche du véhicule avant de continuer.");
      return;
    }
    if (form.immatriculation.trim().length < 4) {
      setErreur("Veuillez saisir une immatriculation valide.");
      return;
    }
    if (!form.found) {
      if (!form.raisonSociale.trim() || !form.marque.trim() || !form.modele.trim()) {
        setErreur("Veuillez renseigner la société, la marque et le modèle du véhicule.");
        return;
      }
      if (!form.gestionnaireEmail.trim() || !form.gestionnaireTel.trim()) {
        setErreur("Veuillez renseigner un email et un téléphone de contact.");
        return;
      }
    }
    setErreur(null);
    onNext(form);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[#1e3a5f]">
          <Truck className="h-5 w-5" />
          1. Identification du véhicule &amp; client
        </CardTitle>
        <CardDescription>
          Saisissez l&apos;immatriculation du camion. S&apos;il est connu, vos informations seront pré-remplies automatiquement.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="immat">Immatriculation *</Label>
            <div className="relative">
              <Input
                id="immat"
                placeholder="Ex : AB-123-CD"
                value={form.immatriculation}
                onChange={(e) => {
                  setSearchedOnce(false);
                  setErreurRecherche(null);
                  setErreur(null);
                  setForm((prev) => ({
                    ...prev,
                    ...(prev.found
                      ? {
                          vin: "",
                          marque: "",
                          modele: "",
                          kilometrage: 0,
                          longueurType: "SOLO" as const,
                          raisonSociale: "",
                          ice: "",
                          typeContrat: "HORS_GARANTIE" as const,
                          gestionnaireNom: "",
                          gestionnaireEmail: "",
                          gestionnaireTel: "",
                          chauffeurNom: "",
                          chauffeurTel: "",
                        }
                      : {}),
                    found: false,
                    clientId: undefined,
                    camionId: undefined,
                    immatriculation: e.target.value.toUpperCase(),
                  }));
                }}
                className="uppercase font-mono text-base pr-10"
              />
              <Search className="h-4 w-4 text-slate-400 absolute right-3 top-3" />
            </div>
            {searching && (
              <p className="text-xs text-slate-500">Recherche du véhicule en cours...</p>
            )}
            {erreurRecherche && <p className="text-sm text-red-600" role="alert">{erreurRecherche}</p>}
          </div>

          {searchedOnce && form.found && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-green-900">
                  <CheckCircle2 className="h-5 w-5 text-[#22c55e]" />
                  Véhicule reconnu : {form.marque} {form.modele}
                </div>
                {form.typeContrat === "GARANTIE_CONSTRUCTEUR" && (
                  <Badge variant="success">
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                    Garantie constructeur
                  </Badge>
                )}
                {form.typeContrat === "CONTRAT_SERVICECARE" && (
                  <Badge variant="success">
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                    Contrat ServiceCare
                  </Badge>
                )}
                {form.typeContrat === "HORS_GARANTIE" && (
                  <Badge variant="secondary">Hors Garantie</Badge>
                )}
              </div>
              <div className="text-sm text-slate-700">
                <p>
                  <strong>Société :</strong> {form.raisonSociale}
                </p>
                <p>
                  <strong>Contact :</strong> {form.gestionnaireNom} ({form.gestionnaireTel})
                </p>
                {form.ice && <p><strong>ICE :</strong> {form.ice}</p>}
                {form.vin && <p><strong>VIN :</strong> {form.vin}</p>}
                <p><strong>Chauffeur :</strong> {form.chauffeurNom || "Non renseigné"} ({form.chauffeurTel || "Non renseigné"})</p>
                <p><strong>Dernier kilométrage connu :</strong> {form.kilometrage.toLocaleString("fr-FR")} km</p>
              </div>
            </div>
          )}

          {searchedOnce && !form.found && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
              <p className="text-sm font-medium text-slate-700">
                Nouveau véhicule : complétez ces informations rapides (sans création de compte).
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Société / Transporteur *</Label>
                  <Input
                    placeholder="Ex : Transports Dupont"
                    value={form.raisonSociale}
                    onChange={(e) => setForm({ ...form, raisonSociale: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nom du contact *</Label>
                  <Input
                    placeholder="Nom du gestionnaire ou chauffeur"
                    value={form.gestionnaireNom}
                    onChange={(e) => setForm({ ...form, gestionnaireNom: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>ICE (optionnel)</Label>
                  <Input
                    placeholder="Identifiant commun de l'entreprise"
                    value={form.ice}
                    onChange={(e) => setForm({ ...form, ice: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Marque *</Label>
                  <Input
                    placeholder="Renault, Volvo, Scania..."
                    value={form.marque}
                    onChange={(e) => setForm({ ...form, marque: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Modèle *</Label>
                  <Input
                    placeholder="Ex : T480, FH500"
                    value={form.modele}
                    onChange={(e) => setForm({ ...form, modele: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>VIN (optionnel)</Label>
                  <Input
                    placeholder="Numéro d'identification du véhicule"
                    value={form.vin}
                    onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Téléphone (SMS) *</Label>
                  <Input
                    placeholder="+33 6 12 34 56 78"
                    value={form.gestionnaireTel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        gestionnaireTel: e.target.value,
                        chauffeurTel: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email *</Label>
                  <Input
                    type="email"
                    placeholder="contact@transport.fr"
                    value={form.gestionnaireEmail}
                    onChange={(e) =>
                      setForm({ ...form, gestionnaireEmail: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nom du chauffeur (optionnel)</Label>
                  <Input
                    value={form.chauffeurNom}
                    onChange={(e) => setForm({ ...form, chauffeurNom: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Téléphone du chauffeur (optionnel)</Label>
                  <Input
                    type="tel"
                    value={form.chauffeurTel}
                    onChange={(e) => setForm({ ...form, chauffeurTel: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {erreur && <p className="text-sm text-red-600 font-medium">{erreur}</p>}

          <div className="flex justify-end">
            <Button type="submit" size="lg">
              Continuer vers le besoin
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
