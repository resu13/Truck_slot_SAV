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
process.env.AUTH_SECRET = "test-secret-uniquement-pour-pointage-unifie";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { NextRequest } = await import("next/server.js");
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { GET, POST } = await import("../src/modules/sav/actions/pointage.ts");
const { GET: planning } = await import("../src/modules/sav/actions/appointments.ts");
const { GET: exportCsv } = await import("../src/modules/sav/actions/export.ts");
const { GET: analytics } = await import("../src/modules/sav/kpi/analytics.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { pointageColor } = await import("../src/modules/sav/services/pointage-progress.ts");
const { OPERATIONS_DUREES_AUTORISEES } = await import("../src/lib/man-authorized-reference.ts");

const suffix = randomUUID();
const client = await prisma.client.create({
  data: { raisonSociale: `Test ${suffix}`, gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000000" },
});
const trucks = await Promise.all(["libre", "urgence", "multiple"].map((name) =>
  prisma.camion.create({ data: { clientId: client.id, immatriculation: `${name}-${suffix}`, marque: "Test", modele: "Test" } })
));
const zones = await Promise.all(["a", "b", "c"].map((name) =>
  prisma.zoneAtelier.create({ data: { nom: `${name}-${suffix}`, type: "POSTE" } })
));
const tokens = {};
for (const role of ["CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL", "RECEPTIONNAIRE"]) {
  const user = await prisma.utilisateurAtelier.create({
    data: { nom: "Test", email: `${role}-${suffix}@example.invalid`, motDePasse: "test", role },
  });
  tokens[role] = await createAtelierToken({ userId: user.id, role });
}
after(async () => { await prisma.$disconnect(); });

async function request(handler, path, role, payload) {
  const req = new NextRequest(`http://localhost${path}`, {
    method: payload ? "POST" : "GET",
    headers: {
      cookie: `truckslot_atelier_session=${tokens[role]}`,
      ...(payload ? { "content-type": "application/json" } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => handler(req));
}

function enter(camionId, zoneId, extra = {}) {
  return request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
    action: "ENTRER", camionId, zoneId, estimationMin: 60, ...extra,
  });
}

async function appointment(camionId, ticket) {
  const start = new Date();
  return prisma.rendezVous.create({
    data: {
      numeroTicket: `${ticket}-${suffix}`, clientId: client.id, camionId,
      typeIntervention: "URGENCE", descriptionPanne: "Test",
      dateDebut: start, dateFin: new Date(start.getTime() + 7200000),
      dureeMinutes: 120, tempsPrevuRdvMin: 120, statut: "EN_COURS",
    },
  });
}

test("les couleurs respectent exactement les seuils de 80 % et 100 %", () => {
  assert.equal(pointageColor(80, 100), "green");
  assert.equal(pointageColor(804, 1000), "orange");
  assert.equal(pointageColor(100, 100), "orange");
  assert.equal(pointageColor(1004, 1000), "red");
});

test("droits : estimation réservée au chef, consultation DG et accueil", async () => {
  const payload = { action: "ENTRER", camionId: trucks[0].id, zoneId: zones[0].id, estimationMin: 60 };
  assert.equal((await request(GET, "/api/sav/pointage", "DIRECTEUR_GENERAL")).status, 200);
  assert.equal((await request(POST, "/api/sav/pointage", "DIRECTEUR_GENERAL", payload)).status, 403);
  assert.equal((await request(POST, "/api/sav/pointage", "RECEPTIONNAIRE", payload)).status, 403);
  assert.equal((await request(POST, "/api/sav/pointage", "DIRECTEUR_SAV", payload)).status, 403);
});

test("opérations proposées : validation serveur, estimation libre du chef et lecture DG sans écriture", async () => {
  await prisma.camion.update({ where: { id: trucks[0].id }, data: { modele: "TGX 18.510", longueurType: "ATTELE" } });
  const base = { action: "ENTRER", camionId: trucks[0].id, zoneId: zones[0].id, estimationMin: 137 };
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { ...base, codesOperations: ["INCONNUE"] })).status, 400);
  const operation = OPERATIONS_DUREES_AUTORISEES.find((item) => item.codeOperation === "MAN-DIAG-01");
  const allowed = operation.autorise;
  try {
    operation.autorise = false;
    assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { ...base, codesOperations: [operation.codeOperation] })).status, 400);
  } finally {
    operation.autorise = allowed;
  }
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { ...base, codesOperations: ["MAN-ENT-04"] })).status, 400);
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { ...base, gammeMan: "TGE", codesOperations: ["MAN-ENT-04"] })).status, 400);
  const started = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { ...base, codesOperations: ["MAN-ENT-02"] });
  assert.equal(started.status, 200);
  const entry = (await started.json()).pointage;
  assert.equal(entry.estimationInitialeMin, 137);
  await prisma.pointageZone.update({ where: { id: entry.id }, data: { entreeAt: new Date(Date.now() - 73 * 3_600_000) } });
  const dg = await request(GET, "/api/sav/pointage", "DIRECTEUR_GENERAL");
  assert.equal(dg.status, 200);
  assert.equal((await dg.json()).pointages.find((item) => item.id === entry.id).statut, "A_VERIFIER");
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: entry.id } })).statut, "EN_COURS");
  assert.equal((await request(GET, "/api/sav/pointage", "CHEF_ATELIER")).status, 200);
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: entry.id } })).statut, "A_VERIFIER");
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { action: "SORTIR", pointageId: entry.id })).status, 400);
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { action: "SORTIR", pointageId: entry.id, motif: "Fin intervention" })).status, 200);
  assert.equal(await prisma.auditCorrectionPointage.count({ where: { pointageId: entry.id, motif: "Fin intervention" } }), 1);
  await prisma.camion.update({ where: { id: trucks[0].id }, data: { modele: "Test", longueurType: "SOLO" } });
});

test("un camion sans dossier utilise le même pointage, avec révision, audit et déplacement", async () => {
  const started = await enter(trucks[0].id, zones[0].id);
  assert.equal(started.status, 200);
  const first = (await started.json()).pointage;
  assert.equal((await request(POST, "/api/sav/pointage", "DIRECTEUR_SAV", {
    action: "REVISER", pointageId: first.id, estimationMin: 75, motif: "Révision test",
  })).status, 403);
  assert.equal(first.rendezVousId, null);
  assert.equal(first.typeIntervention, "URGENCE");
  assert.equal(first.estimationInitialeMin, 60);
  const invalid = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
    action: "REVISER", pointageId: first.id, estimationMin: 75, motif: "",
  });
  assert.equal(invalid.status, 400);
  const revised = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
    action: "REVISER", pointageId: first.id, estimationMin: 75, motif: "Diagnostic complémentaire",
  });
  assert.equal(revised.status, 200);
  assert.equal(await prisma.historiqueRevisionEstimation.count({ where: { pointageId: first.id } }), 1);
  const correction = await request(POST, "/api/sav/pointage", "DIRECTEUR_SAV", {
    action: "CORRIGER", pointageId: first.id, champ: "entreeAt",
    nouvelleValeur: new Date(Date.now() - 600000).toISOString(), motif: "Heure corrigée",
  });
  assert.equal(correction.status, 200);
  assert.equal(await prisma.auditCorrectionPointage.count({ where: { pointageId: first.id } }), 1);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
  const mechanic = await prisma.mecanicien.create({ data: { nom: `report-${suffix}` } });
  const report = await prisma.reportPlanning.create({ data: {
    sourceKey: `camion:${trucks[0].id}`, camionId: trucks[0].id, pointageId: first.id,
    zoneId: zones[0].id, mecanicienId: mechanic.id, statut: "RESERVE", motif: "Suite intervention",
    dateDebut: tomorrow, dateFin: new Date(tomorrow.getTime() + 60 * 60_000),
  } });
  const moved = await enter(trucks[0].id, zones[1].id, { transitionPointageId: first.id, motifSortie: "Déplacement" });
  assert.equal(moved.status, 200);
  const second = (await moved.json()).pointage;
  const closed = await prisma.pointageZone.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(closed.statut, "CLOTURE");
  assert.equal(closed.estimationInitialeMin, 60);
  assert.equal(closed.estimationCouranteMin, 75);
  assert.ok(closed.dureeReelleMin >= 10);
  const movedReport = await prisma.reportPlanning.findUniqueOrThrow({ where: { id: report.id } });
  assert.equal(movedReport.statut, "A_PLANIFIER");
  assert.equal(movedReport.pointageId, second.id);
  assert.equal(movedReport.zoneId, null);
  assert.equal(movedReport.mecanicienId, null);
  assert.equal(await prisma.pointageZone.count({ where: { camionId: trucks[0].id, statut: { in: ["EN_COURS", "A_VERIFIER"] } } }), 1);
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { action: "SORTIR", pointageId: second.id, motif: "Fin intervention" })).status, 200);
});

test("le planning retourne le dépassement actif puis le retire après clôture", async () => {
  const started = await enter(trucks[0].id, zones[0].id, { estimationMin: 1 });
  assert.equal(started.status, 200);
  const pointage = (await started.json()).pointage;
  const correction = await request(POST, "/api/sav/pointage", "DIRECTEUR_SAV", {
    action: "CORRIGER", pointageId: pointage.id, champ: "entreeAt",
    nouvelleValeur: new Date(Date.now() - 120_000).toISOString(), motif: "Correction test",
  });
  assert.equal(correction.status, 200);
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const snapshot = await request(planning, `/api/sav/rdv?date=${date}`, "RECEPTIONNAIRE");
  assert.equal(snapshot.status, 200);
  const active = (await snapshot.json()).pointagesActifs.find((item) => item.id === pointage.id);
  assert.equal(active.estimationCouranteMin, 1);
  assert.ok(Date.now() - new Date(active.entreeAt).getTime() > 60_000);
  assert.equal((await request(POST, "/api/sav/pointage", "DIRECTEUR_SAV", {
    action: "SORTIR", pointageId: pointage.id, clotureFinale: true, motif: "Fin intervention",
  })).status, 200);
  const after = await request(planning, `/api/sav/rdv?date=${date}`, "DIRECTEUR_GENERAL");
  assert.equal((await after.json()).pointagesActifs.some((item) => item.id === pointage.id), false);
  const closed = await prisma.pointageZone.findUniqueOrThrow({ where: { id: pointage.id } });
  assert.ok(closed.ecartExecutionMin > 0);
});

test("un camion avec dossier d'urgence est rattaché au dossier et suit ses statuts", async () => {
  const rdv = await appointment(trucks[1].id, "urgence");
  const started = await enter(trucks[1].id, zones[0].id);
  assert.equal(started.status, 200);
  const pointage = (await started.json()).pointage;
  assert.equal(pointage.rendezVousId, rdv.id);
  assert.equal(pointage.tempsPrevuRdvMin, 120);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).statut, "EN_COURS_ATELIER");
  const moved = await enter(trucks[1].id, zones[1].id, { transitionPointageId: pointage.id, motifSortie: "Déplacement" });
  assert.equal(moved.status, 200);
  const movedPointage = (await moved.json()).pointage;
  assert.equal(movedPointage.rendezVousId, rdv.id);
  assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { action: "SORTIR", pointageId: movedPointage.id, motif: "Fin intervention" })).status, 200);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).statut, "TERMINE_ATELIER");
  const csv = await request(exportCsv, "/api/sav/pointage/export", "DIRECTEUR_GENERAL");
  assert.equal(csv.status, 200);
  const text = await csv.text();
  assert.ok(text.includes(trucks[0].immatriculation));
  assert.ok(text.includes(rdv.numeroTicket));
  const dashboard = await request(analytics, "/api/sav/pointage/analytics", "DIRECTEUR_GENERAL");
  assert.equal(dashboard.status, 200);
  assert.ok((await dashboard.json()).kpis.sessions >= 3);
});

test("les dossiers confirmés et arrivés suivent le parcours de pointage", async () => {
  for (const statut of ["CONFIRME", "ARRIVE"]) {
    const camion = await prisma.camion.create({
      data: { clientId: client.id, immatriculation: `${statut}-${suffix}`, marque: "Test", modele: "Test" },
    });
    const rdv = await appointment(camion.id, statut);
    await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut } });
    const response = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
      action: "ENTRER", rendezVousId: rdv.id, zoneId: zones[0].id, estimationMin: 60,
    });
    assert.equal(response.status, 200);
    assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).statut, "EN_COURS_ATELIER");
    const pointage = (await response.json()).pointage;
    assert.equal((await request(POST, "/api/sav/pointage", "CHEF_ATELIER", { action: "SORTIR", pointageId: pointage.id, motif: "Fin intervention" })).status, 200);
    assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).statut, "TERMINE_ATELIER");
  }
});

test("plusieurs dossiers exigent un choix explicite", async () => {
  const first = await appointment(trucks[2].id, "multiple-a");
  const second = await appointment(trucks[2].id, "multiple-b");
  assert.equal((await enter(trucks[2].id, zones[2].id)).status, 409);
  const selected = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
    action: "ENTRER", rendezVousId: first.id, zoneId: zones[2].id, estimationMin: 60,
  });
  assert.equal(selected.status, 200);
  const pointage = (await selected.json()).pointage;
  assert.equal(pointage.rendezVousId, first.id);
  const wrongTransition = await request(POST, "/api/sav/pointage", "CHEF_ATELIER", {
    action: "ENTRER", rendezVousId: second.id, zoneId: zones[1].id, estimationMin: 60,
    transitionPointageId: pointage.id, motifSortie: "Déplacement",
  });
  assert.equal(wrongTransition.status, 409);
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: pointage.id } })).statut, "EN_COURS");
});

test("la recherche trouve un camion ancien au-delà des 80 derniers et conserve les alertes", async () => {
  const active = await prisma.pointageZone.findFirstOrThrow({ where: { camionId: trucks[2].id, statut: "EN_COURS" } });
  await prisma.pointageZone.update({ where: { id: active.id }, data: { entreeAt: new Date(Date.now() - 13 * 3600000) } });
  await prisma.camion.update({ where: { id: trucks[0].id }, data: { updatedAt: new Date("2020-01-01T00:00:00Z") } });
  await prisma.camion.createMany({
    data: Array.from({ length: 81 }, (_, index) => ({
      clientId: client.id, immatriculation: `recent-${index}-${suffix}`, marque: "Test", modele: "Test",
    })),
  });
  const result = await request(GET, `/api/sav/pointage?q=${encodeURIComponent(trucks[0].immatriculation.toUpperCase())}`, "DIRECTEUR_GENERAL");
  assert.equal(result.status, 200);
  const snapshot = await result.json();
  assert.ok(snapshot.camions.some((truck) => truck.id === trucks[0].id));
  assert.equal(snapshot.pointages.find((entry) => entry.id === active.id).statut, "A_VERIFIER");
});
