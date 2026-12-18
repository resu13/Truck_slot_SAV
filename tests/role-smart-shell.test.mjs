import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { rolePanels, roleActions } from "../src/modules/sav/config/role-panels.ts";
import PointageClient, { PointageActions } from "../src/modules/sav/components/PointageClient.tsx";
import { RoleSmartShell } from "../src/modules/sav/components/role-smart-shell.tsx";
import { AllocationPanel } from "../src/modules/sav/components/AllocationPanel.tsx";
import PilotageClient, { RegularisationAction, RegularisationForm, updateCorrection } from "../src/modules/sav/components/PilotageClient.tsx";
import DgDashboard from "../src/modules/sav/components/DgDashboard.tsx";
import { DeriveHistorique } from "../src/modules/sav/components/DeriveHistorique.tsx";
import AtelierDashboardPage from "../src/modules/sav/components/RdvDashboardClient.tsx";
import { canAccessSavSection } from "../src/modules/sav/services/permissions.ts";
import { deriveParGamme, dureeAvecDerive } from "../src/modules/sav/services/historique-derive.ts";
import { pointageActionSchema } from "../src/modules/sav/schemas/pointage.ts";
import { calculerDureeProposee, gammeDepuisModele } from "../src/lib/man-authorized-reference.ts";

test("les onglets respectent les permissions et excluent le pointage pour l'accueil", () => {
  for (const role of ["RECEPTIONNAIRE", "CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL"]) {
    const sections = rolePanels(role).map((panel) => panel.section);
    for (const section of ["rdv", "pointage", "directeur", "dg"]) {
      assert.equal(sections.includes(section), canAccessSavSection(role, section));
    }
  }
  assert.deepEqual([...new Set(rolePanels("RECEPTIONNAIRE").map((panel) => panel.section))], ["rdv"]);
  assert.deepEqual(rolePanels("RECEPTIONNAIRE").map((panel) => panel.label), ["Timeline Interactive", "Fosses & Sol"]);
});

test("le shell affiche le moteur neutre et le mode lecture seule DG", () => {
  const html = renderToStaticMarkup(React.createElement(RoleSmartShell, { userName: "Test", userRole: "DIRECTEUR_GENERAL" }, "Contenu"));
  assert.match(html, /100 % Déterministe · PostgreSQL/);
  assert.match(html, /Date active/);
  assert.match(html, /Mode lecture seule/);
  assert.doesNotMatch(html, /Base Locale|Ollama/);
});

test("les vues DG n'affichent pas de commande de mutation atelier", () => {
  const pages = [
    React.createElement(PointageClient.default, { userRole: "DIRECTEUR_GENERAL", canEdit: false, canEstimate: false, canRegulate: false, canConfigure: false }),
    React.createElement(PilotageClient.default, { userRole: "DIRECTEUR_GENERAL", canRegulate: false }),
    React.createElement(DgDashboard.default, { userRole: "DIRECTEUR_GENERAL" }),
    React.createElement(AtelierDashboardPage.default, { canManage: false, canMarkArrival: false, canCreateEmergency: false, canViewPointage: true, showHistoryShortcut: true }),
  ];
  for (const page of pages) {
    const html = renderToStaticMarkup(page);
    assert.doesNotMatch(html, /Pointer sortie|Réviser estimation|Déplacer de zone|Régulariser|Synchroniser les suites|Enregistrer le N° OR|Entrée urgence/);
  }
});

test("la régularisation est motivée et ne propose pas l'estimation au directeur SAV", () => {
  const actions = roleActions("DIRECTEUR_SAV");
  const render = (motif, canRegulate = actions.regulate) => renderToStaticMarkup(React.createElement(RegularisationForm, {
    canRegulate, canEstimate: actions.estimate,
    correction: { champ: "entreeAt", valeur: "2026-12-18T10:00", motif },
    onChampChange() {}, onValeurChange() {}, onMotifChange() {}, onSubmit() {},
  }));
  assert.match(render(""), /<button(?=\s|>)[^>]*\sdisabled(?:\s|=|>)/);
  assert.doesNotMatch(render("Motif valide"), /<button(?=\s|>)[^>]*\sdisabled(?:\s|=|>)/);
  assert.doesNotMatch(render("Motif valide"), /Estimation courante/);
  assert.equal(render("Motif valide", false), "");
  const dg = renderToStaticMarkup(React.createElement(RegularisationAction, { canRegulate: false, onOpen() {} }));
  assert.doesNotMatch(dg, /<button/);
});

test("saisir le motif conserve l'heure préremplie de la régularisation", () => {
  const entreeAt = "2026-12-18T10:00:00.000Z";
  const corrections = updateCorrection({}, { id: "p", entreeAt }, "motif", "Motif valide");
  assert.equal(new Date(corrections.p.valeur).toISOString(), entreeAt);
  assert.equal(corrections.p.motif, "Motif valide");
});

test("la dérive de direction indique les données insuffisantes sans inventer de valeur", () => {
  const html = renderToStaticMarkup(React.createElement(DeriveHistorique, { data: { TGX: { dossiers: 3, mediane: 25 }, TGS: { dossiers: 2, mediane: null } } }));
  assert.match(html, /TGX : \+25 min · 3 dossiers/);
  assert.match(html, /TGS : Données insuffisantes/);
});

test("les suggestions filtrent les attelés et proposent un jour hors dimanche sans réservation", () => {
  const options = { configuration: "ATTELE", travees: 2, zones: 1, date: "2026-12-19", isToday: true, rdvs: [], historique: {} };
  const render = (traveesLibres) => renderToStaticMarkup(React.createElement(AllocationPanel, { ...options, traveesLibres }));
  const html = render([{ id: "1", nom: "Solo", accepteAttele: false }, { id: "2", nom: "Attelé", accepteAttele: true }]);
  assert.match(html, /Attelé/);
  assert.doesNotMatch(html, /Solo/);
  const empty = render([]);
  assert.match(empty, /21\/12\/2026/);
  assert.match(empty, /disponibilité à vérifier/);
  assert.doesNotMatch(empty, /<button/);
  assert.doesNotMatch(empty, /Calcul de durée/);
  const chef = renderToStaticMarkup(React.createElement(AllocationPanel, { ...options, traveesLibres: [], canEstimate: true }));
  assert.match(chef, /Calcul de durée/);
});

test("les actions de pointage sont absentes pour le DG et l'accueil et l'estimation réservée au chef", () => {
  for (const role of ["RECEPTIONNAIRE", "CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL"]) {
    const actions = roleActions(role);
    const html = renderToStaticMarkup(React.createElement(PointageActions, {
      canEdit: actions.editPointages, canEstimate: actions.estimate, busy: false,
      onSortir() {}, onReviser() {}, onDeplacer() {},
    }));
    assert.equal(html.includes("Pointer sortie"), actions.editPointages);
    assert.equal(html.includes("Réviser estimation"), role === "CHEF_ATELIER");
    assert.equal(html.includes("Déplacer de zone"), role === "CHEF_ATELIER");
    if (role === "DIRECTEUR_GENERAL" || role === "RECEPTIONNAIRE") assert.doesNotMatch(html, /<button/);
  }
});

test("la médiane utilise la gamme du modèle et exige trois dossiers distincts", () => {
  const passage = (id, reel, modele = "TGX") => ({
    rendezVousId: id, camionId: id, camion: { modele }, dureeReelleMin: reel, estimationCouranteMin: 100,
  });
  assert.equal(deriveParGamme([passage("1", 110), passage("1", 120), passage("2", 140)]).TGX.mediane, null);
  const result = deriveParGamme([passage("1", 110), passage("2", 120), passage("3", 140), passage("4", 180), passage("5", 900, "WMA")]);
  assert.deepEqual(result.TGX, { dossiers: 4, mediane: 30 });
  assert.equal(Object.keys(result).length, 1);
  assert.equal(dureeAvecDerive(120, result.TGX.mediane), 150);
  assert.equal(dureeAvecDerive(120, null), 120);
  assert.equal(dureeAvecDerive(10, -20), 1);
  const multiZone = deriveParGamme([passage("1", 110), passage("1", 120), passage("2", 140), passage("3", 150)]);
  assert.deepEqual(multiZone.TGX, { dossiers: 3, mediane: 40 });
  assert.equal(deriveParGamme([{ ...passage("1", 110), rendezVousId: null }]).TGX, undefined);
  const proposition = calculerDureeProposee({ codesOperations: ["MAN-ENT-02"], gamme: "TGX", estAttele: true });
  assert.equal(proposition.dureeMinutes, 240);
  assert.equal(dureeAvecDerive(proposition.dureeMinutes, 30), 270);
  assert.equal(gammeDepuisModele("WMA"), null);
});

test("les sorties et déplacements exigent un motif", () => {
  assert.equal(pointageActionSchema.safeParse({ action: "SORTIR", pointageId: "p" }).success, false);
  assert.equal(pointageActionSchema.safeParse({ action: "SORTIR", pointageId: "p", motif: "Fin" }).success, true);
  const move = { action: "ENTRER", zoneId: "z", estimationMin: 30, transitionPointageId: "p" };
  assert.equal(pointageActionSchema.safeParse(move).success, false);
  assert.equal(pointageActionSchema.safeParse({ ...move, motifSortie: "Déplacement" }).success, true);
});
