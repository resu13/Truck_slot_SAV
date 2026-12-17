import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ModeleManInput } from "../src/components/ModeleManInput.tsx";
import {
  calculerDureeProposee,
  gammeDepuisModele,
  OPERATIONS_DUREES_AUTORISEES,
  operationsAutorisees,
} from "../src/lib/man-authorized-reference.ts";
import { pointageActionSchema } from "../src/modules/sav/schemas/pointage.ts";

test("les suggestions restent associées à chaque champ et préservent les modèles libres", () => {
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(ModeleManInput, { id: "urgence-modele", value: "TGX 18.510", onChange() {} }),
    React.createElement(ModeleManInput, { id: "reservation-modele", value: "Autre modèle", disabled: true, onChange() {} }),
  ));
  assert.match(html, /id="urgence-modele" list="urgence-modele-gammes"/);
  assert.match(html, /id="reservation-modele" list="reservation-modele-gammes"/);
  assert.match(html, /value="TGX 18\.510"/);
  assert.match(html, /disabled=""[^>]*value="Autre modèle"|value="Autre modèle"[^>]*disabled=""/);
  for (const gamme of ["TGX", "TGS", "TGM", "TGL", "TGE"]) {
    assert.equal(html.split(`<option value="${gamme}">`).length - 1, 2);
  }
});

test("les opérations autorisées sont filtrées par gamme, jamais par VIN", () => {
  assert.ok(operationsAutorisees("TGX").some((op) => op.codeOperation === "MAN-ENT-02"));
  assert.ok(!operationsAutorisees("TGE").some((op) => op.codeOperation === "MAN-ENT-02"));
  assert.ok(operationsAutorisees("TGE").some((op) => op.codeOperation === "MAN-ENT-04"));
  assert.equal(operationsAutorisees().length, OPERATIONS_DUREES_AUTORISEES.filter((op) => op.autorise).length);
  assert.equal(gammeDepuisModele("TGX 18.510"), "TGX");
  assert.equal(gammeDepuisModele("WMA12345678901234"), null);
});

test("la proposition ajoute la majoration attelé une seule fois par opération", () => {
  const solo = calculerDureeProposee({ codesOperations: ["MAN-ENT-02", "MAN-DIAG-01", "MAN-DIAG-01"], gamme: "TGX", estAttele: false });
  const attele = calculerDureeProposee({ codesOperations: ["MAN-ENT-02", "MAN-DIAG-01"], gamme: "TGX", estAttele: true });
  assert.equal(solo.dureeMinutes, 270);
  assert.equal(attele.dureeMinutes, 315);
  assert.deepEqual(calculerDureeProposee({ codesOperations: ["INCONNUE"], estAttele: false }).codesIgnores, ["INCONNUE"]);
});

test("le schéma refuse les opérations inconnues ou désactivées", () => {
  const payload = { action: "ENTRER", zoneId: "zone", estimationMin: 37, codesOperations: ["INCONNUE"] };
  assert.equal(pointageActionSchema.safeParse(payload).success, false);
  const operation = OPERATIONS_DUREES_AUTORISEES.find((op) => op.codeOperation === "MAN-DIAG-01");
  const previous = operation.autorise;
  try {
    operation.autorise = false;
    assert.equal(pointageActionSchema.safeParse({ ...payload, codesOperations: [operation.codeOperation] }).success, false);
    assert.ok(!operationsAutorisees().some((op) => op.codeOperation === operation.codeOperation));
  } finally {
    operation.autorise = previous;
  }
});
