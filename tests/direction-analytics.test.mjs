import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-sans-donnees-reelles";
globalThis.AsyncLocalStorage = AsyncLocalStorage;
const { NextRequest } = await import("next/server.js");
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { GET } = await import("../src/modules/sav/kpi/analytics.ts");

prisma.utilisateurAtelier.findUnique = async ({ where }) => ({ id: where.id, nom: "Test", email: "test@example.invalid", role: where.id, actif: true });
let writes = 0;
prisma.$transaction = async () => { writes++; throw new Error("Écriture inattendue"); };
const now = Date.now();
prisma.pointageZone.findMany = async (args) => args.select
  ? [10, 20, 30].map((ecart, index) => ({ rendezVousId: `d${index}`, camionId: `c${index}`, dureeReelleMin: 60 + ecart, estimationCouranteMin: 60, camion: { modele: "TGX" } }))
  : [{
      entreeAt: new Date(now - 120 * 60_000), sortieAt: new Date(now), dureeReelleMin: 120,
      estimationCouranteMin: 60, tempsPrevuRdvMin: 60, ecartExecutionMin: 60, statut: "CLOTURE",
      zone: { id: "z", nom: "Zone", type: "TRAVEE" }, rendezVous: null, typeIntervention: "DIAGNOSTIC",
    }, {
      entreeAt: new Date(now - 120 * 60_000), sortieAt: new Date(now), dureeReelleMin: 120,
      estimationCouranteMin: 60, tempsPrevuRdvMin: 60, ecartExecutionMin: 60, statut: "CLOTURE",
      zone: { id: "inactive", nom: "Zone inactive", type: "TRAVEE" }, rendezVous: null, typeIntervention: "DIAGNOSTIC",
    }];
prisma.zoneAtelier.findMany = async () => [{ id: "z", type: "TRAVEE" }];
prisma.rendezVous.findMany = async () => [];
prisma.reportPlanning.count = async ({ where }) => where.statut === "A_PLANIFIER" ? 2 : 1;

async function request(role) {
  const token = await createAtelierToken({ userId: role, role });
  const req = new NextRequest("http://localhost/api/sav/pointage/analytics?period=semaine", {
    headers: { cookie: `truckslot_atelier_session=${token}` },
  });
  return workAsyncStorage.run({ forceStatic: true }, () => GET(req));
}

test("les indicateurs direction exposent dérive, reports et occupation sans écriture", async () => {
  assert.equal((await request("RECEPTIONNAIRE")).status, 403);
  for (const role of ["DIRECTEUR_GENERAL", "DIRECTEUR_SAV"]) {
    const response = await request(role);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.deriveHistorique.TGX, { dossiers: 3, mediane: 20 });
    assert.deepEqual(data.reports, { aPlanifier: 2, reserves: 1 });
    assert.deepEqual(data.occupationParType.find((item) => item.type === "SOL"), { type: "SOL", zones: 1, occupationPct: 1 });
    assert.equal(data.occupationParType.find((item) => item.type === "FOSSE").occupationPct, null);
  }
  assert.equal(writes, 0);
});
