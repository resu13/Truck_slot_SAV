import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import Module, { createRequire } from "node:module";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-sans-donnees-reelles-pour-or";
globalThis.AsyncLocalStorage = AsyncLocalStorage;
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { POST: pointage } = await import("../src/modules/sav/actions/pointage.ts");
const { POST: urgence } = await import("../src/modules/sav/actions/emergency-appointment.ts");
const originalResolve = Module._resolveFilename;
const empty = createRequire(import.meta.url).resolve("next/dist/compiled/server-only/empty");
Module._resolveFilename = function (name, ...args) {
  return name === "server-only" ? empty : originalResolve.call(this, name, ...args);
};
const { PATCH: statut } = await import("../src/modules/sav/actions/appointment-status.ts");
Module._resolveFilename = originalResolve;

prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id, nom: "Test", email: "test@example.invalid", role: where.id, actif: true,
});

async function request(handler, role, payload, method = "POST") {
  const token = await createAtelierToken({ userId: role, role });
  const req = new Request("http://localhost/api/sav/test", {
    method, headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${token}` },
    body: JSON.stringify(payload),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => handler(req));
}

test("entrée et démarrage sont bloqués sans OR dans la transaction ; OR valide accepté", async () => {
  let number = null;
  let writes = 0;
  let currentRdv = true;
  const dossier = () => ({
    id: "rdv", camionId: "camion", statut: "ARRIVE", numeroOR: number,
    typeIntervention: "DIAGNOSTIC", configurationArrivee: "SOLO",
    traveeId: null, mecanicienId: null, tempsPrevuRdvMin: 60,
    heureArriveeAtelier: null, dateDebut: new Date(0), dateFin: new Date(1),
  });
  prisma.$transaction = async (callback) => callback({
    zoneAtelier: { findFirst: async () => ({ id: "zone", nom: "Zone", traveeId: null, travee: null }) },
    rendezVous: {
      findUnique: async () => currentRdv ? dossier() : null,
      findMany: async () => [],
      update: async () => { writes++; return dossier(); },
    },
    camion: { findUnique: async () => ({ modele: "TGX", longueurType: "SOLO" }) },
    pointageZone: {
      findFirst: async () => null,
      create: async () => { writes++; return { id: "pointage" }; },
    },
    reportPlanning: { findFirst: async () => null, findMany: async () => [] },
  });
  const entree = { action: "ENTRER", rendezVousId: "rdv", zoneId: "zone", estimationMin: 60 };
  assert.equal((await request(pointage, "CHEF_ATELIER", entree)).status, 409);
  assert.equal((await request(statut, "CHEF_ATELIER", { rdvId: "rdv", nouveauStatut: "EN_COURS" }, "PATCH")).status, 409);
  assert.equal(writes, 0);
  number = "  ";
  assert.equal((await request(pointage, "CHEF_ATELIER", entree)).status, 409);
  number = "OR-123";
  assert.equal((await request(pointage, "DIRECTEUR_GENERAL", entree)).status, 403);
  assert.equal(writes, 0);
  assert.equal((await request(statut, "CHEF_ATELIER", { rdvId: "rdv", nouveauStatut: "EN_COURS" }, "PATCH")).status, 200);
  assert.equal((await request(pointage, "CHEF_ATELIER", entree)).status, 200);
  assert.equal(writes, 3);
  currentRdv = false;
  const withoutDossier = { action: "ENTRER", camionId: "camion", zoneId: "zone", estimationMin: 60 };
  assert.equal((await request(pointage, "CHEF_ATELIER", withoutDossier)).status, 409);
  assert.equal(writes, 3);
});

test("une urgence exige l'OR et l'enregistre avec son auteur", async () => {
  let writes = 0;
  let created;
  prisma.$transaction = async (callback) => callback({
    travee: { findFirst: async () => ({ id: "bay" }) },
    pointageZone: { findFirst: async () => null },
    reportPlanning: { findFirst: async () => null },
    rendezVous: {
      findFirst: async () => null,
      count: async () => 0,
      create: async ({ data }) => { writes++; created = data; return data; },
    },
    camion: {
      findUnique: async () => ({ id: "truck", clientId: "client", kilometrage: 0, vin: null }),
      update: async () => { writes++; return { id: "truck", clientId: "client" }; },
    },
    client: { update: async () => { writes++; } },
  });
  const body = {
    immatriculation: "TEST123", marque: "MAN", modele: "TGX", raisonSociale: "Test",
    gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000000",
    descriptionPanne: "Test panne", traveeId: "bay",
  };
  assert.equal((await request(urgence, "RECEPTIONNAIRE", body)).status, 400);
  assert.equal((await request(urgence, "DIRECTEUR_GENERAL", { ...body, numeroOR: "OR-1" })).status, 403);
  assert.equal(writes, 0);
  assert.equal((await request(urgence, "RECEPTIONNAIRE", { ...body, numeroOR: " OR-1 " })).status, 201);
  assert.equal(created.numeroOR, "OR-1");
  assert.equal(created.orRenseigneParId, "RECEPTIONNAIRE");
  assert.ok(created.orRenseigneAt instanceof Date);
});
