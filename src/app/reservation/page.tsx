"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StepIndicateur } from "./components/StepIndicateur";
import { StepVehicule } from "./components/StepVehicule";
import { StepBesoin } from "./components/StepBesoin";
import { StepCreneau } from "./components/StepCreneau";
import { StepConfirmation } from "./components/StepConfirmation";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";
import { TruckBackground } from "@/components/TruckBackground";
import type {
  CreneauSelectionne,
  RdvConfirme,
  StepBesoinData,
  StepVehiculeData,
} from "./types";

export default function ReservationPage() {
  const [etape, setEtape] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [erreurApi, setErreurApi] = useState<string | null>(null);
  const [rdvConfirme, setRdvConfirme] = useState<RdvConfirme | null>(null);

  const [vehicule, setVehicule] = useState<StepVehiculeData>({
    found: false,
    immatriculation: "",
    vin: "",
    marque: "",
    modele: "",
    kilometrage: 0,
    longueurType: "SOLO",
    raisonSociale: "",
    ice: "",
    typeContrat: "HORS_GARANTIE",
    gestionnaireNom: "",
    gestionnaireEmail: "",
    gestionnaireTel: "",
    chauffeurNom: "",
    chauffeurTel: "",
  });

  const [besoin, setBesoin] = useState<StepBesoinData>({
    typeIntervention: "DIAGNOSTIC",
    kilometrage: 0,
    configurationArrivee: "SOLO",
    descriptionPanne: "",
    photoUrl: null,
  });

  async function handleConfirm(creneau: CreneauSelectionne) {
    setSubmitting(true);
    setErreurApi(null);

    try {
      const payload = {
        ...(vehicule.clientId
          ? { clientId: vehicule.clientId }
          : {
              newClient: {
                raisonSociale: vehicule.raisonSociale,
                ice: vehicule.ice,
                gestionnaireNom: vehicule.gestionnaireNom || vehicule.raisonSociale,
                gestionnaireEmail: vehicule.gestionnaireEmail,
                gestionnaireTel: vehicule.gestionnaireTel,
                chauffeurNom: vehicule.chauffeurNom || vehicule.gestionnaireNom,
                chauffeurTel: vehicule.chauffeurTel || vehicule.gestionnaireTel,
              },
            }),
        ...(vehicule.clientId
          ? {
              chauffeurNom: vehicule.chauffeurNom,
              chauffeurTel: vehicule.chauffeurTel,
            }
          : {}),
        ...(vehicule.camionId
          ? { camionId: vehicule.camionId }
          : {
              newCamion: {
                immatriculation: vehicule.immatriculation,
                vin: vehicule.vin || undefined,
                marque: vehicule.marque,
                modele: vehicule.modele,
                kilometrage: besoin.kilometrage,
                longueurType: besoin.configurationArrivee,
              },
            }),
        kilometrage: besoin.kilometrage,
        typeIntervention: besoin.typeIntervention,
        configurationArrivee: besoin.configurationArrivee,
        descriptionPanne: besoin.descriptionPanne,
        photoUrl: besoin.photoUrl,
        traveeId: creneau.traveeId,
        mecanicienId: creneau.mecanicienId,
        dateDebut: new Date(creneau.dateDebut).toISOString(),
        dateFin: new Date(creneau.dateFin).toISOString(),
        dureeMinutes: creneau.dureeMinutes,
      };

      const res = await fetch("/api/reservation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setErreurApi(data.error ?? "Impossible de confirmer le rendez-vous.");
      } else {
        setRdvConfirme(data.rdv);
        setEtape(4);
      }
    } catch {
      setErreurApi("Erreur réseau lors de la confirmation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative isolate min-h-screen">
      <TruckBackground overlayClassName="bg-white/40" />
      <header className="bg-[#1e3a5f] text-white py-4 px-4 shadow-sm">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg">
            <CompanyLogo />
            <span>TruckSlot SAV</span>
          </Link>
          <Link
            href="/"
            className="text-xs sm:text-sm text-slate-200 hover:text-white inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-4 w-4" />
            Accueil
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <StepIndicateur etapeActuelle={etape} />

        {etape === 1 && (
          <StepVehicule
            initialData={vehicule}
            onNext={(data) => {
              setVehicule(data);
              setBesoin((prev) => ({
                ...prev,
                kilometrage: data.kilometrage || prev.kilometrage,
                configurationArrivee: data.longueurType || prev.configurationArrivee,
              }));
              setEtape(2);
            }}
          />
        )}

        {etape === 2 && (
          <StepBesoin
            initialData={besoin}
            kilometrageConnu={vehicule.kilometrage}
            onBack={() => setEtape(1)}
            onNext={(data) => {
              setBesoin(data);
              setEtape(3);
            }}
          />
        )}

        {etape === 3 && (
          <StepCreneau
            besoin={besoin}
            onBack={() => setEtape(2)}
            onSelectAndConfirm={handleConfirm}
            submitting={submitting}
            erreurApi={erreurApi}
          />
        )}

        {etape === 4 && rdvConfirme && <StepConfirmation rdv={rdvConfirme} />}
      </main>
    </div>
  );
}
