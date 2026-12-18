import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import Module, { createRequire } from "node:module";
import { after, test } from "node:test";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL doit désigner une base de test locale dédiée.");
const database = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) || database.pathname !== "/truckslot_occupancy_test") {
  throw new Error("Les tests exigent la base locale dédiée truckslot_occupancy_test.");
}
process.env.DATABASE_URL = databaseUrl;
process.env.DIRECT_URL = databaseUrl;
process.env.AUTH_SECRET = "test-secret-emplacements-uniquement-pour-integration";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { NextRequest } = await import("next/server.js");
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { POST } = await import("../src/modules/sav/actions/zones.ts");
const { GET: planning } = await import("../src/modules/sav/actions/appointments.ts");
const { reserverCreneauDansTransaction } = await import("../src/lib/scheduling-engine.ts");

after(async () => { await prisma.$disconnect(); });

test("fosses et emplacements au sol sont liés, réservables et contrôlent les attelés", async () => {
  const suffix = randomUUID();
  const user = await prisma.utilisateurAtelier.create({ data: { nom: "Test", email: `${suffix}@example.invalid`, motDePasse: "test", role: "CHEF_ATELIER" } });
  const token = await createAtelierToken({ userId: user.id, role: user.role });
  async function create(type) {
    const request = new NextRequest("http://localhost/api/sav/pointage/zones", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${token}` },
      body: JSON.stringify({ nom: `${type}-${suffix}`, type }),
    });
    return workAsyncStorage.run({ forceStatic: true }, () => POST(request));
  }
  assert.equal((await create("TRAVEE")).status, 400);
  const sol = await create("POSTE");
  const fosse = await create("FOSSE");
  assert.equal(sol.status, 201);
  assert.equal(fosse.status, 201);
  const zones = [(await sol.json()).zone, (await fosse.json()).zone];
  assert.ok(zones.every((zone) => zone.traveeId));
  const date = new Date();
  const dateParam = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const request = new NextRequest(`http://localhost/api/sav/rdv?date=${dateParam}`, {
    headers: { cookie: `truckslot_atelier_session=${token}` },
  });
  const response = await workAsyncStorage.run({ forceStatic: true }, () => planning(request));
  assert.equal(response.status, 200);
  const snapshot = await response.json();
  for (const zone of zones) {
    assert.equal(snapshot.travees.find((item) => item.id === zone.traveeId).type, zone.type);
    assert.equal(snapshot.zones.some((item) => item.id === zone.id), false);
  }

  const client = await prisma.client.create({ data: { raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "0" } });
  const camion = await prisma.camion.create({ data: { clientId: client.id, immatriculation: suffix, marque: "MAN", modele: "TGX" } });
  const mecanicien = await prisma.mecanicien.create({ data: { nom: suffix } });
  const start = new Date();
  start.setDate(start.getDate() + 7);
  while (start.getDay() === 0 || start.getDay() === 6) start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const reserve = (zone, configurationArrivee, offset) => {
    const dateDebut = new Date(start.getTime() + offset * 60_000);
    return prisma.$transaction((tx) => reserverCreneauDansTransaction(tx, {
      clientId: client.id, camionId: camion.id, traveeId: zone.traveeId, mecanicienId: mecanicien.id,
      typeIntervention: "DIAGNOSTIC", configurationArrivee, descriptionPanne: "Test",
      dateDebut, dateFin: new Date(dateDebut.getTime() + 60 * 60_000), dureeMinutes: 60,
    }));
  };
  for (const [index, zone] of zones.entries()) {
    await assert.rejects(reserve(zone, "ATTELE", index * 120), /RESSOURCE_INDISPONIBLE/);
    const rdv = await reserve(zone, "SOLO", index * 120);
    assert.equal(rdv.traveeId, zone.traveeId);
    const pointage = await prisma.pointageZone.create({ data: {
      zoneId: zone.id, camionId: camion.id, utilisateurEntreeId: user.id,
      typeIntervention: "DIAGNOSTIC", estimationInitialeMin: 60, estimationCouranteMin: 60,
    } });
    await assert.rejects(reserve(zone, "SOLO", 360 + index * 60), /EMPLACEMENT_OCCUPE/);
    await prisma.pointageZone.update({ where: { id: pointage.id }, data: { statut: "CLOTURE", sortieAt: new Date() } });
  }

  await prisma.travee.update({ where: { id: zones[0].traveeId }, data: { accepteAttele: true } });
  const attele = await reserve(zones[0], "ATTELE", 240);
  const require = createRequire(import.meta.url);
  const headers = require("next/headers");
  const cache = require("next/cache");
  const cookies = headers.cookies;
  const revalidate = cache.revalidatePath;
  const resolveFilename = Module._resolveFilename;
  headers.cookies = async () => ({ get: () => ({ value: token }) });
  cache.revalidatePath = () => {};
  Module._resolveFilename = function (request, ...args) {
    return request === "server-only" ? require.resolve("next/dist/compiled/server-only/empty") : resolveFilename.call(this, request, ...args);
  };
  try {
    const { saveTravee } = await import("../src/app/atelier/parametres/actions.ts");
    const form = new FormData();
    form.set("id", zones[0].traveeId);
    form.set("nom", zones[0].nom);
    form.set("type", "POSTE");
    form.set("estActive", "on");
    assert.equal((await saveTravee(form)).ok, false);
    await prisma.rendezVous.update({ where: { id: attele.id }, data: { statut: "ANNULE" } });
    assert.equal((await saveTravee(form)).ok, true);
  } finally {
    headers.cookies = cookies;
    cache.revalidatePath = revalidate;
    Module._resolveFilename = resolveFilename;
  }
});
