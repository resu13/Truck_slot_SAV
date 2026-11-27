"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Calendar, Truck, Wrench, AlertTriangle, FileText, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { STATUTS_LABELS, TYPES_INTERVENTION_LABELS } from "@/lib/constants";

interface RdvDetails {
  id: string;
  numeroTicket: string;
  typeIntervention: string;
  configurationArrivee: string;
  descriptionPanne: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  statut: string;
  tokenAnnulation: string;
  client: { raisonSociale: string };
  camion: { immatriculation: string; marque: string; modele: string };
  travee: { nom: string } | null;
  mecanicien: { nom: string } | null;
}

export default function GestionRdvPage() {
  const params = useParams<{ token: string }>();
  const [rdv, setRdv] = useState<RdvDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/rdv/${params.token}`);
        if (!res.ok) {
          setErreur("Rendez-vous introuvable.");
          return;
        }
        const data = await res.json();
        setRdv(data.rdv);
      } catch {
        setErreur("Erreur lors du chargement du rendez-vous.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [params.token]);

  async function handleAnnuler() {
    if (!rdv) return;
    setCancelling(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/rdv/${params.token}`, {
        method: "PATCH",
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.error ?? "Annulation impossible.");
      } else {
        setRdv({ ...rdv, statut: "ANNULE" });
        setMessage("Votre rendez-vous a bien été annulé.");
      }
    } catch {
      setErreur("Erreur réseau.");
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] text-slate-600">
        Chargement de votre dossier...
      </div>
    );
  }

  if (!rdv) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
        <Card className="max-w-md w-full text-center p-6">
          <p className="text-red-600 font-medium mb-4">{erreur ?? "Dossier introuvable"}</p>
          <Link href="/">
            <Button variant="outline">Retour à l&apos;accueil</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const dateDebut = new Date(rdv.dateDebut);
  const peutAnnuler =
    rdv.statut === "CONFIRME" &&
    new Date() <= new Date(dateDebut.getTime() - 24 * 60 * 60 * 1000);

  return (
    <div className="min-h-screen bg-[#f8fafc] py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-[#1e3a5f]">
          <ArrowLeft className="h-4 w-4" />
          Accueil TruckSlot
        </Link>

        <Card>
          <CardHeader className="border-b border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardDescription>Ticket SAV</CardDescription>
                <CardTitle className="text-2xl text-[#1e3a5f]">
                  {rdv.numeroTicket}
                </CardTitle>
              </div>
              <Badge
                variant={
                  rdv.statut === "PRET_RETRAIT"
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

          <CardContent className="pt-6 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50">
                <Truck className="h-5 w-5 text-[#1e3a5f] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    {rdv.camion.immatriculation}
                  </div>
                  <div className="text-slate-600">
                    {rdv.camion.marque} {rdv.camion.modele}
                  </div>
                  <div className="text-xs text-slate-500">{rdv.client.raisonSociale}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50">
                <Calendar className="h-5 w-5 text-[#1e3a5f] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    {dateDebut.toLocaleDateString("fr-FR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </div>
                  <div className="text-slate-600">
                    {dateDebut.toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    ({rdv.dureeMinutes} min)
                  </div>
                  <div className="text-xs text-slate-500">
                    {rdv.travee?.nom ?? "Travée à attribuer"}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1e3a5f]">
                <Wrench className="h-4 w-4" />
                {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention} ({rdv.configurationArrivee})
              </div>
              <p className="text-sm text-slate-700">{rdv.descriptionPanne}</p>
              {rdv.mecanicien && (
                <p className="text-xs text-slate-500 pt-1">
                  Mécanicien assigné : {rdv.mecanicien.nom}
                </p>
              )}
            </div>

            {message && (
              <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
                {message}
              </div>
            )}

            {erreur && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {erreur}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              {(rdv.statut === "PRET_RETRAIT" || rdv.statut === "CLOTURE") && (
                <Link href={`/rdv/${rdv.tokenAnnulation}/bon-sortie`}>
                  <Button variant="default">
                    <FileText className="h-4 w-4" />
                    Voir / Imprimer le Bon de sortie
                  </Button>
                </Link>
              )}

              {rdv.statut === "CONFIRME" && (
                peutAnnuler ? (
                  <Button
                    variant="destructive"
                    onClick={handleAnnuler}
                    disabled={cancelling}
                  >
                    {cancelling ? "Annulation..." : "Annuler mon rendez-vous"}
                  </Button>
                ) : (
                  <p className="text-xs text-slate-500">
                    Annulation en ligne impossible à moins de 24h du créneau. Contactez directement l&apos;atelier.
                  </p>
                )
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
