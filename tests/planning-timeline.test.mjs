import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanningTimeline } from "../src/modules/sav/components/PlanningTimeline.tsx";
import { DepassementsPlanning } from "../src/modules/sav/components/DepassementsPlanning.tsx";
import { KPICards } from "../src/modules/sav/components/KPICards.tsx";
import { pointagesVisiblesSurDate, selectionnerDossiersEnCours } from "../src/modules/sav/services/planning-en-cours.ts";

test("le compteur réunit les dossiers et les suites actifs sans doublon et exclut les statuts terminés", () => {
  const active = { id: "rdv-a", statut: "EN_COURS", typeIntervention: "DIAGNOSTIC" };
  const arrived = { id: "rdv-b", statut: "ARRIVE", typeIntervention: "DIAGNOSTIC" };
  const finished = { id: "rdv-c", statut: "TERMINE_ATELIER", typeIntervention: "DIAGNOSTIC" };
  const canceled = { id: "rdv-d", statut: "ANNULE", typeIntervention: "DIAGNOSTIC" };
  const reports = [
    { rendezVousId: active.id, rendezVous: active },
    { rendezVousId: arrived.id, rendezVous: arrived },
    { rendezVousId: finished.id, rendezVous: finished },
    { rendezVousId: canceled.id, rendezVous: canceled },
  ];
  const pointages = [
    { id: "p1", rendezVousId: active.id, camionId: "truck-a", rendezVous: active },
    { id: "p2", rendezVousId: finished.id, camionId: "truck-c", rendezVous: finished },
    { id: "p3", rendezVousId: canceled.id, camionId: "truck-d", rendezVous: canceled },
    { id: "p4", rendezVousId: null, camionId: "truck-e", rendezVous: null },
  ];
  const selected = selectionnerDossiersEnCours([active, finished, canceled], reports, pointages);
  assert.deepEqual([...selected].sort(), ["camion:truck-e", "rdv:rdv-a", "rdv:rdv-b"]);
  const html = renderToStaticMarkup(React.createElement(KPICards, { rdvs: [active, finished, canceled], reports, pointages }));
  assert.match(html, /Dossiers en cours<\/p><p[^>]*>3<\/p>/);
});

test("un pointage de la veille en dépassement et sa suite sont comptés une seule fois à la date visible", () => {
  const entry = {
    id: "p", rendezVousId: "rdv", camionId: "truck",
    entreeAt: new Date(2030, 0, 4, 17).toISOString(), estimationCouranteMin: 60,
    zone: { type: "TRAVEE", nom: "A" }, camion: { immatriculation: "TEST" },
    rendezVous: { statut: "EN_COURS_ATELIER", numeroTicket: "RDV-1" },
  };
  const rdv = { id: "rdv", statut: "EN_COURS_ATELIER", typeIntervention: "DIAGNOSTIC" };
  const report = { rendezVousId: "rdv", pointageId: "p", camionId: "truck", rendezVous: rdv };
  const now = new Date(2030, 0, 5, 10).getTime();
  for (const [date, today] of [["2030-01-05", "2030-01-05"], ["2030-01-07", "2030-01-05"]]) {
    const pointages = pointagesVisiblesSurDate([entry], [report], date, today);
    const selected = selectionnerDossiersEnCours([rdv], [report], pointages);
    assert.deepEqual([...selected], ["rdv:rdv"]);
    assert.match(renderToStaticMarkup(React.createElement(DepassementsPlanning, { pointages, maintenant: now })), /RDV-1.*TEST/);
    assert.match(renderToStaticMarkup(React.createElement(KPICards, { rdvs: [rdv], reports: [report], pointages })), /Dossiers en cours<\/p><p[^>]*>1<\/p>/);
  }
  assert.deepEqual(pointagesVisiblesSurDate([entry], [], "2030-01-07", "2030-01-05"), []);
  assert.deepEqual(pointagesVisiblesSurDate([entry], [report], "2030-01-04", "2030-01-05"), []);
  assert.deepEqual(pointagesVisiblesSurDate([{ ...entry, entreeAt: new Date(2030, 0, 6).toISOString() }], [], "2030-01-05", "2030-01-05"), []);
  assert.equal(selectionnerDossiersEnCours([], [], []).size, 0);
});

test("les reports et pointages sont comptés séparément seulement quand ils représentent des interventions distinctes", () => {
  const rdv = { id: "ancien", statut: "EN_COURS" };
  const pointage = { id: "p", rendezVousId: null, camionId: "truck", entreeAt: new Date(2030, 0, 4).toISOString(), rendezVous: null };
  const reports = [
    { rendezVousId: rdv.id, rendezVous: rdv },
    { rendezVousId: null, pointageId: "ancien-pointage", camionId: "truck", rendezVous: null },
    { rendezVousId: "termine", rendezVous: { id: "termine", statut: "CLOTURE" } },
    { rendezVousId: "pret", rendezVous: { id: "pret", statut: "PRET_RETRAIT" } },
    { rendezVousId: "confirme", rendezVous: { id: "confirme", statut: "CONFIRME" } },
  ];
  const visible = pointagesVisiblesSurDate([pointage], reports, "2030-01-07", "2030-01-05");
  assert.deepEqual([...selectionnerDossiersEnCours([], reports, visible)].sort(), ["camion:truck", "rdv:ancien"]);
  assert.deepEqual([...selectionnerDossiersEnCours([], reports, [])], ["rdv:ancien"]);
});

test("les suites affichent le technicien réservé ou le technicien initial non réservé", () => {
  const truck = { immatriculation: "TEST", marque: "Test", modele: "Test", client: { raisonSociale: "Test" } };
  const common = { camion: truck, motif: "Suite intervention", dateDebut: "2030-01-07T08:00:00", dateFin: "2030-01-07T18:00:00" };
  const html = renderToStaticMarkup(React.createElement(PlanningTimeline, {
    selectedDate: "2030-01-07",
    travees: [{ id: "bay", nom: "Travée", accepteAttele: false }],
    zones: [],
    rdvs: [],
    pointagesActifs: [],
    maintenant: 0,
    reports: [
      { ...common, id: "reserved", statut: "RESERVE", traveeId: "bay", mecanicien: { nom: "Technicien réservé" }, rendezVous: { numeroTicket: "RDV-1" } },
      { ...common, id: "pending", statut: "A_PLANIFIER", rendezVous: { numeroTicket: "RDV-2", mecanicien: { nom: "Technicien initial" } } },
    ],
    onSelectRdv: () => {},
  }));
  assert.match(html, /Technicien réservé/);
  assert.match(html, /Technicien initial : Technicien initial.*non réservé/);
  assert.match(html, /À planifier/);
});

test("alerte uniquement après dépassement strict, avec estimation et durée écoulée", () => {
  const start = Date.parse("2030-01-07T08:00:00Z");
  const entry = {
    id: "p", entreeAt: new Date(start).toISOString(), estimationCouranteMin: 60,
    zone: { type: "TRAVEE", nom: "A" }, camion: { immatriculation: "TEST" },
    rendezVous: { numeroTicket: "RDV-1" },
  };
  const render = (now, pointages = [entry]) => renderToStaticMarkup(React.createElement(DepassementsPlanning, { pointages, maintenant: now }));
  assert.equal(render(start + 60 * 60_000), "");
  const html = render(start + 61 * 60_000);
  assert.match(html, /Dépassement d&#x27;estimation/);
  assert.match(html, /estimé 60 min, écoulé 61 min/);
  assert.match(html, /RDV-1.*TEST.*Au sol A/);
  assert.equal(render(start + 61 * 60_000, []), "");
});

test("l'occupation prolongée d'une travée est visible jusqu'à la fermeture sans masquer les rendez-vous", () => {
  const start = new Date(2030, 0, 7, 9);
  const html = renderToStaticMarkup(React.createElement(PlanningTimeline, {
    selectedDate: "2030-01-07",
    travees: [{ id: "bay", nom: "Travée", accepteAttele: false }],
    zones: [],
    rdvs: [], reports: [], onSelectRdv: () => {},
    maintenant: start.getTime() + 61 * 60_000,
    pointagesActifs: [{
      id: "active", entreeAt: start.toISOString(), estimationCouranteMin: 60,
      zone: { traveeId: "bay" }, camion: { immatriculation: "TEST" },
    }],
  }));
  assert.match(html, /Occupation prolongée : TEST/);
  assert.match(html, /TEST/);
  assert.match(html, /Estimation dépassée/);
  assert.match(html, /right:0/);
});
