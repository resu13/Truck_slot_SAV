import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-sans-donnees-reelles";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { NextRequest } = await import("next/server.js");
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { POST } = await import("../src/modules/sav/actions/pointage.ts");
const { GET } = await import("../src/modules/sav/actions/appointments.ts");

prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id, nom: "Test", email: "test@example.invalid", role: where.id, actif: true,
});
let transactions = 0;
prisma.$transaction = async () => { transactions++; throw new Error("Écriture inattendue"); };
let pointageReads = 0;
prisma.pointageZone.findMany = async () => { pointageReads++; return []; };
prisma.travee.findMany = async () => [];
prisma.zoneAtelier.findMany = async () => [];
prisma.rendezVous.findMany = async () => [];
prisma.mecanicien.findMany = async () => [];
prisma.reportPlanning.findMany = async () => [{
  id: "report", pointageId: "pointage-secret", pointage: { typeIntervention: "URGENCE" }, rendezVous: null,
}];

async function request(handler, role, path, body) {
  const token = await createAtelierToken({ userId: role, role });
  const request = new NextRequest(`http://localhost${path}`, {
    method: body ? "POST" : "GET",
    headers: { cookie: `truckslot_atelier_session=${token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => handler(request));
}

test("aucune mutation de pointage pour le DG ou l'accueil, ni d'estimation pour le directeur SAV", async () => {
  transactions = 0;
  for (const role of ["DIRECTEUR_GENERAL", "RECEPTIONNAIRE"]) {
    const response = await request(POST, role, "/api/sav/pointage", {
      action: "SORTIR", pointageId: "p", motif: "Fin intervention",
    });
    assert.equal(response.status, 403);
  }
  const response = await request(POST, "DIRECTEUR_SAV", "/api/sav/pointage", {
    action: "CORRIGER", pointageId: "p", champ: "estimationCouranteMin", nouvelleValeur: "42", motif: "Correction",
  });
  assert.equal(response.status, 403);
  assert.equal(transactions, 0);
});

test("le planning de l'accueil ne reçoit pas les pointages ni les estimations d'atelier", async () => {
  pointageReads = 0;
  const response = await request(GET, "RECEPTIONNAIRE", "/api/sav/rdv");
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.pointagesActifs, []);
  assert.equal(body.reports[0].pointageId, null);
  assert.equal(body.reports[0].pointage, null);
  assert.equal("deriveHistorique" in body, false);
  assert.equal(pointageReads, 0);
  assert.equal(transactions, 0);
});

test("une sortie motivée enregistre le motif et la clôture dans la même transaction", async () => {
  const operations = [];
  prisma.$transaction = async (callback) => {
    transactions++;
    return callback({
      pointageZone: {
        findUnique: async () => ({
          id: "p", statut: "A_VERIFIER", entreeAt: new Date(Date.now() - 3_600_000),
          estimationCouranteMin: 30, rendezVousId: null,
        }),
        update: async ({ data }) => { operations.push({ type: "sortie", data }); return { id: "p" }; },
      },
      auditCorrectionPointage: {
        create: async ({ data }) => { operations.push({ type: "audit", data }); },
      },
      reportPlanning: {
        updateMany: async () => { operations.push({ type: "reports" }); },
      },
    });

  };
  transactions = 0;
  assert.equal((await request(POST, "CHEF_ATELIER", "/api/sav/pointage", {
    action: "SORTIR", pointageId: "p",
  })).status, 400);
  assert.equal(transactions, 0);
  assert.equal((await request(POST, "CHEF_ATELIER", "/api/sav/pointage", {
    action: "SORTIR", pointageId: "p", motif: "Fin intervention",
  })).status, 200);
  assert.equal(transactions, 1);
  assert.deepEqual(operations.map((operation) => operation.type), ["sortie", "audit", "reports"]);
  assert.equal(operations[1].data.motif, "Fin intervention");
  assert.equal(operations[1].data.auteurId, "CHEF_ATELIER");
});

test("la régularisation directeur exige un motif et audite la correction dans la transaction", async () => {
  const writes = [];
  transactions = 0;
  prisma.$transaction = async (callback) => {
    transactions++;
    return callback({
      pointageZone: {
        findUnique: async () => ({ id: "p", statut: "A_VERIFIER", entreeAt: new Date("2026-12-18T08:00:00Z"), sortieAt: null, estimationCouranteMin: 60, tempsPrevuRdvMin: null }),
        update: async ({ data }) => { writes.push({ type: "update", data }); return { id: "p" }; },
      },
      auditCorrectionPointage: {
        create: async ({ data }) => { writes.push({ type: "audit", data }); },
      },
    });
  };
  const payload = { action: "CORRIGER", pointageId: "p", champ: "entreeAt", nouvelleValeur: "2026-12-18T08:30:00Z" };
  assert.equal((await request(POST, "DIRECTEUR_SAV", "/api/sav/pointage", payload)).status, 400);
  assert.equal((await request(POST, "DIRECTEUR_GENERAL", "/api/sav/pointage", { ...payload, motif: "Correction" })).status, 403);
  assert.equal(transactions, 0);
  assert.equal((await request(POST, "DIRECTEUR_SAV", "/api/sav/pointage", { ...payload, motif: "Correction" })).status, 200);
  assert.equal(transactions, 1);
  assert.deepEqual(writes.map((entry) => entry.type), ["audit", "update"]);
  assert.equal(writes[0].data.motif, "Correction");
  assert.equal(writes[0].data.auteurId, "DIRECTEUR_SAV");
  assert.equal(writes[1].data.entreeAt.toISOString(), "2026-12-18T08:30:00.000Z");
});
