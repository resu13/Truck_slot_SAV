"use client";

import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { ModeleManInput } from "@/components/ModeleManInput";
import type { AtelierMecanicien, AtelierTravee } from "../types";
import { numeroORValide } from "../validators/or";

interface VehiculeTrouve {
  camion: {
    vin: string | null;
    marque: string;
    modele: string;
    kilometrage: number;
  };
  client: {
    raisonSociale: string;
    ice: string | null;
    gestionnaireNom: string;
    gestionnaireEmail: string;
    gestionnaireTel: string;
    chauffeurNom: string | null;
    chauffeurTel: string | null;
  };
}

export function UrgenceForm({ onCreated, inline = false }: { onCreated: () => void; inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [travees, setTravees] = useState<AtelierTravee[]>([]);
  const [mecaniciens, setMecaniciens] = useState<AtelierMecanicien[]>([]);
  const [ressourcesChargees, setRessourcesChargees] = useState(false);
  const [rechercheImmat, setRechercheImmat] = useState(false);
  const [vehiculeConnu, setVehiculeConnu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [immatriculation, setImmatriculation] = useState("");
  const [vin, setVin] = useState("");
  const [marque, setMarque] = useState("MAN");
  const [modele, setModele] = useState("TGX");
  const [raisonSociale, setRaisonSociale] = useState("");
  const [ice, setIce] = useState("");
  const [gestionnaireNom, setGestionnaireNom] = useState("");
  const [gestionnaireEmail, setGestionnaireEmail] = useState("");
  const [gestionnaireTel, setGestionnaireTel] = useState("");
  const [chauffeurNom, setChauffeurNom] = useState("");
  const [chauffeurTel, setChauffeurTel] = useState("");
  const [numeroBonCommande, setNumeroBonCommande] = useState("");
  const [kilometrage, setKilometrage] = useState("0");
  const [configurationArrivee, setConfigurationArrivee] = useState<"SOLO" | "ATTELE">("SOLO");
  const [descriptionPanne, setDescriptionPanne] = useState("");
  const [traveeId, setTraveeId] = useState("");
  const [mecanicienId, setMecanicienId] = useState("");

  useEffect(() => {
    if (!open || immatriculation.trim().length < 4) {
      setVehiculeConnu(false);
      setRechercheImmat(false);
      return;
    }
    const controller = new AbortController();
    setRechercheImmat(true);
    const timer = window.setTimeout(async () => {
      setErreur(null);
      try {
        const res = await fetch(`/api/sav/rdv/urgence/camion/${encodeURIComponent(immatriculation.trim())}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Recherche du véhicule impossible.");
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (data.found && data.camion && data.client) {
          const known: VehiculeTrouve = data;
          setVehiculeConnu(true);
          setVin(known.camion.vin ?? "");
          setMarque(known.camion.marque);
          setModele(known.camion.modele);
          setKilometrage(String(known.camion.kilometrage));
          setRaisonSociale(known.client.raisonSociale);
          setIce(known.client.ice ?? "");
          setGestionnaireNom(known.client.gestionnaireNom);
          setGestionnaireEmail(known.client.gestionnaireEmail);
          setGestionnaireTel(known.client.gestionnaireTel);
          setChauffeurNom(known.client.chauffeurNom ?? "");
          setChauffeurTel(known.client.chauffeurTel ?? "");
        } else {
          setVehiculeConnu(false);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErreur(error instanceof Error ? error.message : "Recherche du véhicule impossible.");
        }
      } finally {
        if (!controller.signal.aborted) setRechercheImmat(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, immatriculation]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function chargerRessources() {
      setRessourcesChargees(false);
      setErreur(null);
      try {
        const res = await fetch(
          `/api/sav/rdv/resources?configurationArrivee=${configurationArrivee}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Chargement des disponibilités impossible.");
        const bays: AtelierTravee[] = data.traveesLibres ?? [];
        const techs: AtelierMecanicien[] = data.mecaniciens ?? [];
        setTravees(bays);
        setMecaniciens(techs);
        setTraveeId((current) => bays.some((bay) => bay.id === current) ? current : bays[0]?.id ?? "");
        setMecanicienId((current) => techs.some((tech) => tech.id === current) ? current : "");
      } catch (error) {
        if (!controller.signal.aborted) {
          setErreur(error instanceof Error ? error.message : "Chargement des disponibilités impossible.");
        }
      } finally {
        if (!controller.signal.aborted) setRessourcesChargees(true);
      }
    }
    chargerRessources();
    return () => controller.abort();
  }, [open, configurationArrivee]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setErreur(null);
    try {
      const res = await fetch("/api/sav/rdv/urgence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          immatriculation,
          vin,
          marque,
          modele,
          raisonSociale,
          ice,
          gestionnaireNom,
          gestionnaireEmail,
          gestionnaireTel,
          chauffeurNom,
          chauffeurTel,
          numeroBonCommande,
          kilometrage: Number(kilometrage),
          configurationArrivee,
          descriptionPanne,
          traveeId,
          mecanicienId: mecanicienId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur lors de l'enregistrement.");
      setOpen(false);
      setImmatriculation("");
      setVin("");
      setMarque("MAN");
      setModele("TGX");
      setRaisonSociale("");
      setIce("");
      setGestionnaireNom("");
      setGestionnaireEmail("");
      setGestionnaireTel("");
      setChauffeurNom("");
      setChauffeurTel("");
      setKilometrage("0");
      setDescriptionPanne("");
      setNumeroBonCommande("");
      setVehiculeConnu(false);
      onCreated();
    } catch (error) {
      setErreur(error instanceof Error ? error.message : "Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="orange"
        size="lg"
        onClick={() => {
          setErreur(null);
          setOpen(true);
        }}
        className={inline ? "h-auto w-full whitespace-normal px-3 py-3" : "fixed bottom-6 right-6 z-40 rounded-full px-6 shadow-xl"}
      >
        <Zap className="h-5 w-5" />
        + Entrée Urgence / Sans RDV
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#f97316]">
            <Zap className="h-5 w-5" />
            Entrée Urgence / Sans RDV
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <DialogContent className="max-h-[70vh] space-y-4 overflow-y-auto">
            <p className="text-sm text-slate-600">
              Créneau immédiat de 120 minutes. L&apos;emplacement et le technicien sont revérifiés au moment de la création.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="urgence-immat">Immatriculation *</Label>
                <Input
                  id="urgence-immat"
                  required
                  minLength={4}
                  placeholder="MAN-123-PL"
                  className="font-mono uppercase"
                  value={immatriculation}
                  onChange={(event) => {
                    if (vehiculeConnu) {
                      setVin("");
                      setMarque("MAN");
                      setModele("TGX");
                      setKilometrage("0");
                      setRaisonSociale("");
                      setIce("");
                      setGestionnaireNom("");
                      setGestionnaireEmail("");
                      setGestionnaireTel("");
                      setChauffeurNom("");
                      setChauffeurTel("");
                    }
                    setVehiculeConnu(false);
                    setImmatriculation(event.target.value.toUpperCase());
                  }}
                />
                {rechercheImmat && <p className="text-xs text-slate-500">Recherche du véhicule…</p>}
                {vehiculeConnu && <p className="text-xs font-medium text-green-700">Véhicule et dossier client préremplis.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-vin">VIN</Label>
                <Input id="urgence-vin" value={vin} disabled={vehiculeConnu} onChange={(event) => setVin(event.target.value.toUpperCase())} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-marque">Marque *</Label>
                <Input id="urgence-marque" required value={marque} disabled={vehiculeConnu} onChange={(event) => setMarque(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-modele">Gamme / modèle *</Label>
                <ModeleManInput id="urgence-modele" required value={modele} disabled={vehiculeConnu} onChange={(event) => setModele(event.target.value)} />
                {!vehiculeConnu && <p className="text-xs text-slate-500">Choisissez une gamme MAN ou saisissez un modèle librement.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-km">Kilométrage</Label>
                <Input id="urgence-km" type="number" min={0} required value={kilometrage} onChange={(event) => setKilometrage(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-config">Configuration à l&apos;arrivée</Label>
                <Select id="urgence-config" value={configurationArrivee} onChange={(event) => setConfigurationArrivee(event.target.value as "SOLO" | "ATTELE")}>
                  <option value="SOLO">Tracteur seul · SOLO</option>
                  <option value="ATTELE">Avec remorque · ATTELE</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-societe">Société *</Label>
                <Input id="urgence-societe" required minLength={2} value={raisonSociale} disabled={vehiculeConnu} onChange={(event) => setRaisonSociale(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-ice">ICE</Label>
                <Input id="urgence-ice" value={ice} disabled={vehiculeConnu} onChange={(event) => setIce(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-manager">Contact gestionnaire *</Label>
                <Input id="urgence-manager" required value={gestionnaireNom} disabled={vehiculeConnu} onChange={(event) => setGestionnaireNom(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-email">E-mail gestionnaire *</Label>
                <Input id="urgence-email" type="email" required value={gestionnaireEmail} disabled={vehiculeConnu} onChange={(event) => setGestionnaireEmail(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-tel">Téléphone gestionnaire *</Label>
                <Input id="urgence-tel" type="tel" required minLength={6} value={gestionnaireTel} disabled={vehiculeConnu} onChange={(event) => setGestionnaireTel(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-chauffeur">Chauffeur</Label>
                <Input id="urgence-chauffeur" value={chauffeurNom} onChange={(event) => setChauffeurNom(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-chauffeur-tel">Téléphone chauffeur</Label>
                <Input id="urgence-chauffeur-tel" type="tel" value={chauffeurTel} onChange={(event) => setChauffeurTel(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-bc">N° OR / bon de commande *</Label>
                <Input id="urgence-bc" required maxLength={100} value={numeroBonCommande} onChange={(event) => setNumeroBonCommande(event.target.value)} />
                <p className={numeroORValide(numeroBonCommande) ? "text-xs text-green-700" : "text-xs text-red-700"}>{numeroORValide(numeroBonCommande) ? "OR prêt à enregistrer" : "OR manquant"}</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-travee">Emplacement libre *</Label>
                <Select id="urgence-travee" required value={traveeId} disabled={!ressourcesChargees || travees.length === 0} onChange={(event) => setTraveeId(event.target.value)}>
                  <option value="">Choisir un emplacement</option>
                  {travees.map((travee) => (
                    <option key={travee.id} value={travee.id}>
                      {travee.type === "FOSSE" ? "Fosse" : "Au sol"} · {travee.nom}{travee.accepteAttele ? " · ensemble attelé accepté" : " · SOLO"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgence-technicien">Technicien (optionnel)</Label>
                <Select id="urgence-technicien" value={mecanicienId} disabled={!ressourcesChargees} onChange={(event) => setMecanicienId(event.target.value)}>
                  <option value="">À affecter</option>
                  {mecaniciens.map((technicien) => (
                    <option key={technicien.id} value={technicien.id}>
                      {technicien.nom} · {technicien.specialite.replaceAll("_", " ")}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {ressourcesChargees && travees.length === 0 && (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Aucun emplacement compatible n&apos;est libre pour les 120 prochaines minutes.
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="urgence-description">Description de l&apos;immobilisation *</Label>
              <Textarea id="urgence-description" required minLength={3} value={descriptionPanne} onChange={(event) => setDescriptionPanne(event.target.value)} placeholder="Décrivez la panne et le contexte d’immobilisation…" />
            </div>
            {erreur && <p role="alert" className="text-sm text-red-600">{erreur}</p>}
          </DialogContent>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Fermer</Button>
            <Button type="submit" variant="orange" disabled={loading || rechercheImmat || !ressourcesChargees || !traveeId || !numeroORValide(numeroBonCommande)}>
              {loading ? "Création..." : "Placer immédiatement à l’atelier"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
