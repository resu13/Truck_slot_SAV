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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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
        <div style="display: flex; align-items: center; gap: 12px;">
          <img src="/man-logo.webp" alt="MAN Truck &amp; Bus" style="width: 100px; height: auto; object-fit: contain;" />
          <div>
            <h1 style="margin: 0; font-size: 24px; color: #1e3a5f; font-weight: 800;">${escapeHtml(ATELIER_NOM)}</h1>
              <p style="margin: 4px 0 0; font-size: 13px; color: #64748b;">${escapeHtml(ATELIER_ADRESSE)}</p>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b;">Bon de Sortie Atelier</div>
          <div style="font-size: 22px; font-weight: 800; color: #1e3a5f;">${escapeHtml(rdv.numeroTicket)}</div>
          <div style="font-size: 12px; color: #64748b;">Clôturé le ${escapeHtml(dateCloture)}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px;">
        <div style="background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <h2 style="margin: 0 0 10px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Client</h2>
          <p style="margin: 4px 0;"><strong>Société :</strong> ${escapeHtml(rdv.client.raisonSociale)}</p>
          <p style="margin: 4px 0;"><strong>Gestionnaire :</strong> ${escapeHtml(rdv.client.gestionnaireNom)}</p>
          <p style="margin: 4px 0;"><strong>ICE :</strong> ${escapeHtml(rdv.client.ice ?? "Non renseigné")}</p>
          <p style="margin: 4px 0;"><strong>Tél :</strong> ${escapeHtml(rdv.client.gestionnaireTel)}</p>
          <p style="margin: 4px 0;"><strong>Chauffeur :</strong> ${escapeHtml(rdv.client.chauffeurNom ?? "Non renseigné")}</p>
          <p style="margin: 4px 0;"><strong>Tél. chauffeur :</strong> ${escapeHtml(rdv.client.chauffeurTel ?? "Non renseigné")}</p>
        </div>
        <div style="background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <h2 style="margin: 0 0 10px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Véhicule</h2>
          <p style="margin: 4px 0;"><strong>Immatriculation :</strong> ${escapeHtml(rdv.camion.immatriculation)}</p>
          <p style="margin: 4px 0;"><strong>Modèle :</strong> ${escapeHtml(`${rdv.camion.marque} ${rdv.camion.modele}`)}</p>
          <p style="margin: 4px 0;"><strong>VIN :</strong> ${escapeHtml(rdv.camion.vin ?? "Non renseigné")}</p>
          <p style="margin: 4px 0;"><strong>Kilométrage :</strong> ${escapeHtml(rdv.camion.kilometrage.toLocaleString("fr-FR"))} km</p>
        </div>
      </div>

      <div style="background: #f8fafc; padding: 18px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 28px;">
        <h2 style="margin: 0 0 12px; font-size: 13px; text-transform: uppercase; color: #1e3a5f;">Détails de l'intervention</h2>
        <p style="margin: 4px 0;"><strong>Type :</strong> ${escapeHtml(typeLabel)} (${escapeHtml(rdv.configurationArrivee)})</p>
        <p style="margin: 4px 0;"><strong>Date d'entrée :</strong> ${escapeHtml(dateIntervention)} — <strong>Durée prévue :</strong> ${escapeHtml(String(rdv.dureeMinutes))} min</p>
        <p style="margin: 4px 0;"><strong>N° OR / bon de commande :</strong> ${escapeHtml(rdv.numeroBonCommande ?? "Non renseigné")}</p>
        <p style="margin: 4px 0;"><strong>Travée :</strong> ${escapeHtml(rdv.travee?.nom ?? "—")} &nbsp;|&nbsp; <strong>Mécanicien :</strong> ${escapeHtml(rdv.mecanicien?.nom ?? "—")}</p>
        <p style="margin: 12px 0 4px;"><strong>Travaux / Panne signalée :</strong></p>
        <p style="margin: 0; white-space: pre-wrap; color: #334155;">${escapeHtml(rdv.descriptionPanne)}</p>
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

      <footer style="margin-top: 24px; padding-top: 10px; border-top: 1px solid #cbd5e1; color: #475569; font-size: 8px; line-height: 1.5; break-inside: avoid;">
        <div>Route côtière 111, km 10 600 — Quartier industriel Aïn Sebaâ, 20 590 Casablanca, Maroc</div>
        <div>Société Anonyme au capital de 100 000 000,00 MAD · R.C. Casablanca : 63 401 · Patente : 306 53 392</div>
        <div>I.F. : 01900292 · C.N.S.S. : 2159813 · I.C.E. : 001529444000046 · Tél. : +212 522 350 750 / 522 350 053 / 522 350 462 · Fax : +212 522 355 448</div>
        <div>Email : <a href="mailto:man@sefamar.ma" style="color: inherit; text-decoration: none;">man@sefamar.ma</a> · Internet : <a href="https://www.manmaroc.ma" style="color: inherit; text-decoration: none;">www.manmaroc.ma</a></div>
        <div>BMCI — Agence Zenata, compte n° 013.780.01075.00038600140.48 · AWB, compte n° 007.780.00.05419000000186.55</div>
      </footer>
    </div>
  `;
}
