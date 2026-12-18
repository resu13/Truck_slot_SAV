import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FicheIntervention } from "../src/modules/sav/components/FicheIntervention.tsx";
import { canManageSavAppointments, canReceiveSavAppointments } from "../src/modules/sav/services/permissions.ts";

const rdv = {
  id: "rdv-1",
  numeroTicket: "SAV-123",
  numeroOR: null,
  statut: "ARRIVE",
  dateDebut: "2030-01-01T08:00:00Z",
  dateFin: "2030-01-01T10:00:00Z",
  typeIntervention: "DIAGNOSTIC",
  descriptionPanne: "Contrôle moteur",
  dureeMinutes: 120,
  configurationArrivee: "SOLO",
  kilometrageAuRdv: 100,
  traveeId: null,
  mecanicienId: null,
  travee: null,
  mecanicien: null,
  camion: { immatriculation: "TEST-123", marque: "MAN", modele: "TGX", vin: null, kilometrage: 100 },
  client: {
    raisonSociale: "Client test",
    typeContrat: "HORS_GARANTIE",
    gestionnaireNom: "Contact",
    gestionnaireEmail: "contact@example.invalid",
    gestionnaireTel: "0123456789",
  },
};

function renderDossier(role, numeroOR = null) {
  return renderToStaticMarkup(React.createElement(FicheIntervention, {
    rdv: { ...rdv, numeroOR },
    open: true,
    travees: [],
    mecaniciens: [],
    rdvs: [],
    canManage: canManageSavAppointments(role),
    canMarkArrival: canReceiveSavAppointments(role),
    onOpenChange() {},
    onStatutUpdated() {},
    onAffectationUpdated() {},
  }));
}

test("la fiche de l'historique affiche le dossier et son état en lecture seule pour le DG", () => {
  const html = renderDossier("DIRECTEUR_GENERAL");
  assert.match(html, /SAV-123/);
  assert.match(html, /TEST-123/);
  assert.match(html, /Contrôle moteur/);
  assert.match(html, /Arrivé/);
  assert.doesNotMatch(html, /Démarrer l&#x27;intervention|Annuler le rendez-vous|<select/);
});

test("la fiche conserve les actions autorisées au chef d'atelier", () => {
  const html = renderDossier("CHEF_ATELIER");
  assert.match(html, /OR manquant/);
  assert.match(html, /<button[^>]*\sdisabled=""[^>]*>🔧 Démarrer l&#x27;intervention/);
  const avecOR = renderDossier("CHEF_ATELIER", "OR-123");
  assert.match(avecOR, /OR validé/);
  assert.doesNotMatch(avecOR, /<button[^>]*\sdisabled=""[^>]*>🔧 Démarrer l&#x27;intervention/);
  assert.match(avecOR, /🔧 Démarrer l&#x27;intervention/);
  assert.match(html, /Annuler le rendez-vous/);
});
