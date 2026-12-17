"use client";

import { useEffect, useState } from "react";
import { Search, ShieldCheck, CheckCircle2, Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ModeleManInput } from "@/components/ModeleManInput";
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
  const [verificationEmail, setVerificationEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [reservationVerified, setReservationVerified] = useState(false);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);

  useEffect(() => {
    const immat = form.immatriculation.trim();
    if (immat.length < 4) {
      setSearchedOnce(false);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      setErreurRecherche(null);
      try {
        const res = await fetch(`/api/camion/${encodeURIComponent(immat)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Échec de la recherche");
        const data = await res.json();
        if (controller.signal.aborted) return;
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
            ice: "",
            typeContrat: data.client.typeContrat,
            gestionnaireNom: "",
            gestionnaireEmail: "",
            gestionnaireTel: "",
            chauffeurNom: "",
            chauffeurTel: "",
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
        if (!controller.signal.aborted) {
          setErreurRecherche("La recherche du véhicule a échoué. Vérifiez votre connexion et réessayez.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form.immatriculation]);

  async function demanderCode() {
    if (!verificationEmail.trim()) {
      setErreur("Saisissez l’adresse e-mail du contact enregistré pour recevoir un code.");
      return;
    }
    setVerificationBusy(true);
    setErreur(null);
    setVerificationMessage(null);
    try {
      const response = await fetch("/api/reservation/verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          immatriculation: form.immatriculation,
          email: verificationEmail,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible d’envoyer le code.");
      setCodeRequested(true);
      setVerificationMessage(data.message);
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Impossible d’envoyer le code.");
    } finally {
      setVerificationBusy(false);
    }
  }

  async function confirmerCode() {
    setVerificationBusy(true);
    setErreur(null);
    try {
      const response = await fetch("/api/reservation/verification/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          immatriculation: form.immatriculation,
          email: verificationEmail,
          code: verificationCode,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Le code est invalide ou expiré.");
      setReservationVerified(true);
      setVerificationMessage("Contact vérifié. Vous pouvez poursuivre la réservation.");
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Le code est invalide ou expiré.");
    } finally {
      setVerificationBusy(false);
    }
  }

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
    if (form.found && !reservationVerified) {
      setErreur("Vérifiez l’adresse e-mail enregistrée avant de continuer.");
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
                  setVerificationEmail("");
                  setVerificationCode("");
                  setCodeRequested(false);
                  setReservationVerified(false);
                  setVerificationMessage(null);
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
                <p>Les coordonnées du contact et du chauffeur restent protégées.</p>
                {form.vin && <p><strong>VIN :</strong> {form.vin}</p>}
                <p><strong>Dernier kilométrage connu :</strong> {form.kilometrage.toLocaleString("fr-FR")} km</p>
              </div>
              <div className="border-t border-green-200 pt-3 space-y-3">
                <p className="text-sm font-medium text-slate-800">
                  Vérifiez que vous êtes autorisé à réserver ce véhicule.
                </p>
                <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor="verification-email">E-mail du contact enregistré</Label>
                    <Input
                      id="verification-email"
                      type="email"
                      autoComplete="email"
                      value={verificationEmail}
                      disabled={reservationVerified || verificationBusy}
                      onChange={(e) => setVerificationEmail(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={demanderCode}
                    disabled={verificationBusy || reservationVerified}
                  >
                    {verificationBusy ? "Envoi..." : "Envoyer un code"}
                  </Button>
                </div>
                {codeRequested && !reservationVerified && (
                  <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor="verification-code">Code reçu par e-mail</Label>
                      <Input
                        id="verification-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={confirmerCode}
                      disabled={verificationBusy || verificationCode.length !== 6}
                    >
                      {verificationBusy ? "Vérification..." : "Vérifier le code"}
                    </Button>
                  </div>
                )}
                {verificationMessage && (
                  <p className="text-sm text-green-800" role="status">{verificationMessage}</p>
                )}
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
                    placeholder="MAN"
                    value={form.marque}
                    onChange={(e) => setForm({ ...form, marque: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reservation-modele">Gamme / modèle *</Label>
                  <ModeleManInput
                    id="reservation-modele"
                    placeholder="Ex : TGX 18.510"
                    value={form.modele}
                    onChange={(e) => setForm({ ...form, modele: e.target.value })}
                  />
                  <p className="text-xs text-slate-500">Choisissez une gamme MAN ou saisissez un modèle librement.</p>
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
