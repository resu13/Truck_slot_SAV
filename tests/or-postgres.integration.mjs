import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL doit désigner une base de test locale dédiée.");
const database = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) || database.pathname !== "/truckslot_occupancy_test") {
  throw new Error("Les tests exigent la base locale dédiée truckslot_occupancy_test.");
}
process.env.DATABASE_URL = databaseUrl;
process.env.DIRECT_URL = databaseUrl;
process.env.AUTH_SECRET = "test-secret-sans-donnees-reelles-pour-or";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { POST } = await import("../src/modules/sav/actions/pointage.ts");
const { PATCH } = await import("../src/modules/sav/actions/appointment-order-number.ts");
const suffix = randomUUID();
const chef = await prisma.utilisateurAtelier.create({ data: {
  nom: "Test", email: `or-chef-${suffix}@example.invalid`, motDePasse: "test", role: "CHEF_ATELIER",
} });
const dg = await prisma.utilisateurAtelier.create({ data: {
  nom: "Test", email: `or-dg-${suffix}@example.invalid`, motDePasse: "test", role: "DIRECTEUR_GENERAL",
} });
const client = await prisma.client.create({ data: {
  raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000000",
} });
const camion = await prisma.camion.create({ data: {
  clientId: client.id, immatriculation: `OR-${suffix}`, marque: "MAN", modele: "TGX",
} });
const zone = await prisma.zoneAtelier.create({ data: { nom: `OR-${suffix}`, type: "POSTE" } });
const now = new Date();
const rdv = await prisma.rendezVous.create({ data: {
  numeroTicket: `OR-${suffix}`, clientId: client.id, camionId: camion.id, statut: "ARRIVE",
  typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: now,
  dateFin: new Date(now.getTime() + 3_600_000), dureeMinutes: 60,
} });

after(async () => {
  await prisma.pointageZone.deleteMany({ where: { rendezVousId: rdv.id } });
  await prisma.rendezVous.delete({ where: { id: rdv.id } });
  await prisma.zoneAtelier.delete({ where: { id: zone.id } });
  await prisma.camion.delete({ where: { id: camion.id } });
  await prisma.client.delete({ where: { id: client.id } });
  await prisma.utilisateurAtelier.deleteMany({ where: { id: { in: [chef.id, dg.id] } } });
  await prisma.$disconnect();
});

async function request(handler, user, method, data) {
  const token = await createAtelierToken({ userId: user.id, role: user.role });
  const req = new Request("http://localhost/api/sav/test", {
    method, headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${token}` },
    body: JSON.stringify(data),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => handler(req));
}

test("l'entrée est atomiquement refusée sans OR, puis autorisée après enregistrement", async () => {
  const entree = { action: "ENTRER", rendezVousId: rdv.id, zoneId: zone.id, estimationMin: 60 };
  assert.equal((await request(POST, chef, "POST", entree)).status, 409);
  assert.equal((await request(PATCH, dg, "PATCH", { rdvId: rdv.id, numeroOR: "OR-123" })).status, 403);
  assert.equal((await request(POST, dg, "POST", entree)).status, 403);
  assert.equal(await prisma.pointageZone.count({ where: { rendezVousId: rdv.id } }), 0);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).numeroOR, null);
  assert.equal((await request(PATCH, chef, "PATCH", { rdvId: rdv.id, numeroOR: " OR-123 " })).status, 200);
  assert.equal((await request(POST, chef, "POST", entree)).status, 200);
  assert.equal(await prisma.pointageZone.count({ where: { rendezVousId: rdv.id } }), 1);
  const saved = await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } });
  assert.equal(saved.numeroOR, "OR-123");
  assert.equal(saved.orRenseigneParId, chef.id);
  assert.ok(saved.orRenseigneAt);
});
