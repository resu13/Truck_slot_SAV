import {
  ATELIER_ADRESSE,
  ATELIER_NOM,
  TYPES_INTERVENTION_LABELS,
} from "@/lib/constants";
import type {
  Camion,
  Client,
  Mecanicien,
  RendezVous,
  Travee,
} from "@prisma/client";

export type RdvComplet = RendezVous & {
  client: Client;
  camion: Camion;
  travee: Travee | null;
  mecanicien: Mecanicien | null;
};

export function genererBonSortieHTML(rdv: RdvComplet): string {
  const dateIntervention = new Date(rdv.dateDebut).toLocaleString("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  });
  const dateCloture = new Date(rdv.updatedAt).toLocaleString("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  });
  const typeLabel =
    TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention;

  return `
    <div style="font-family: Inter, system-ui, sans-serif; max-width: 800px; margin: 0 auto; color: #0f172a; padding: 32px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1e3a5f; padding-bottom: 20px; margin-bottom: 24px;">
        <div>
          <h1 style="margin: 0; font-size: 24px; color: #1e3a5f; font-weight: 800;">🚛 ${ATELIER_NOM}</h1>
          <p style="margin: 4px 0 0; font-size: 13px; color: #64748b;">${ATELIER_ADRESSE}</p>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b;">Bon de Sortie Atelier</div>
          <div style="font-size: 22px; font-weight: 800; color: #1e3a5f;">${rdv.numeroTicket}</div>
          <div style="font-size: 12px; color: #64748b;">Clôturé le ${dateCloture}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px;">
        <div style="background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <h2 style="margin: 0 0 10px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Client</h2>
          <p style="margin: 4px 0;"><strong>Société :</strong> ${rdv.client.raisonSociale}</p>
          <p style="margin: 4px 0;"><strong>Gestionnaire :</strong> ${rdv.client.gestionnaireNom}</p>
          <p style="margin: 4px 0;"><strong>Tél :</strong> ${rdv.client.gestionnaireTel}</p>
          <p style="margin: 4px 0;"><strong>Chauffeur :</strong> ${rdv.client.chauffeurNom ?? "Non renseigné"}</p>
        </div>
        <div style="background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <h2 style="margin: 0 0 10px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Véhicule</h2>
          <p style="margin: 4px 0;"><strong>Immatriculation :</strong> ${rdv.camion.immatriculation}</p>
          <p style="margin: 4px 0;"><strong>Modèle :</strong> ${rdv.camion.marque} ${rdv.camion.modele}</p>
          <p style="margin: 4px 0;"><strong>VIN :</strong> ${rdv.camion.vin ?? "Non renseigné"}</p>
          <p style="margin: 4px 0;"><strong>Kilométrage :</strong> ${rdv.camion.kilometrage.toLocaleString("fr-FR")} km</p>
        </div>
      </div>

      <div style="background: #f8fafc; padding: 18px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 28px;">
        <h2 style="margin: 0 0 12px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Détails de l'intervention</h2>
        <p style="margin: 4px 0;"><strong>Type :</strong> ${typeLabel} (${rdv.configurationArrivee})</p>
        <p style="margin: 4px 0;"><strong>Date d'entrée :</strong> ${dateIntervention} — <strong>Durée prévue :</strong> ${rdv.dureeMinutes} min</p>
        <p style="margin: 4px 0;"><strong>Travée :</strong> ${rdv.travee?.nom ?? "—"} &nbsp;|&nbsp; <strong>Mécanicien :</strong> ${rdv.mecanicien?.nom ?? "—"}</p>
        <p style="margin: 12px 0 4px;"><strong>Travaux / Panne signalée :</strong></p>
        <p style="margin: 0; white-space: pre-wrap; color: #334155;">${rdv.descriptionPanne}</p>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 32px;">
        <div style="border-top: 1px dashed #94a3b8; padding-top: 10px;">
          <div style="font-size: 12px; color: #64748b;">Signature & Tampon Atelier</div>
          <div style="height: 60px;"></div>
        </div>
        <div style="border-top: 1px dashed #94a3b8; padding-top: 10px;">
          <div style="font-size: 12px; color: #64748b;">Signature Chauffeur / Réception</div>
          <div style="height: 60px;"></div>
        </div>
      </div>
    </div>
  `;
}
