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
process.env.AUTH_SECRET = "test-secret-uniquement-pour-l-integration";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { POST } = await import("../src/modules/sav/actions/pointage.ts");
const { PATCH: affecterTechnicien } = await import("../src/modules/sav/actions/appointment-assignment.ts");
const resolveFilename = Module._resolveFilename;
const serverOnlyEmpty = createRequire(import.meta.url).resolve("next/dist/compiled/server-only/empty");
Module._resolveFilename = function (request, ...args) {
  return request === "server-only" ? serverOnlyEmpty : resolveFilename.call(this, request, ...args);
};
const { PATCH: changerStatut } = await import("../src/modules/sav/actions/appointment-status.ts");
Module._resolveFilename = resolveFilename;
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { getAvailableSlots, replanifierRendezVous, reserverCreneauDansTransaction } = await import("../src/lib/scheduling-engine.ts");
const { DUREES_INTERVENTION } = await import("../src/lib/constants.ts");
const { Prisma } = await import("@prisma/client");

const suffix = randomUUID();
const user = await prisma.utilisateurAtelier.create({
  data: { nom: "Test", email: `${suffix}@example.invalid`, motDePasse: "test", role: "CHEF_ATELIER" },
});
const client = await prisma.client.create({
  data: { raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000000" },
});
const trucks = await Promise.all(["a", "b", "c"].map((id) => prisma.camion.create({
  data: { clientId: client.id, immatriculation: `${suffix}-${id}`, marque: "Test", modele: "Test" },
})));
const mechanic = await prisma.mecanicien.create({ data: { nom: `Test ${suffix}` } });
const token = await createAtelierToken({ userId: user.id, role: user.role });

after(async () => { await prisma.$disconnect(); });

async function zone(name, traveeId) {
  return prisma.zoneAtelier.create({ data: { nom: `${name}-${suffix}`, type: traveeId ? "TRAVEE" : "POSTE", traveeId } });
}

async function pointage(payload, sessionToken = token) {
  const request = new Request("http://localhost/api/sav/pointage", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${sessionToken}` },
    body: JSON.stringify(payload),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => POST(request));
}

function enter(camionId, zoneId, extra = {}) {
  return pointage({ action: "ENTRER", camionId, zoneId, estimationMin: 60, ...extra });
}

function assignBay(rdvId, traveeId, sessionToken = token) {
  const request = new Request("http://localhost/api/sav/rdv/affectation", {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${sessionToken}` },
    body: JSON.stringify({ rdvId, traveeId }),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => affecterTechnicien(request));
}

function startIntervention(rdvId) {
  const request = new Request("http://localhost/api/sav/rdv/statut", {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${token}` },
    body: JSON.stringify({ rdvId, nouveauStatut: "EN_COURS" }),
  });
  return workAsyncStorage.run({ forceStatic: true }, () => changerStatut(request));
}

async function exit(pointageId) {
  const response = await pointage({ action: "SORTIR", pointageId, clotureFinale: true, motif: "Fin intervention" });
  assert.equal(response.status, 200);
}

function futureSlot() {
  const start = new Date();
  start.setDate(start.getDate() + 7);
  while (start.getDay() === 0 || start.getDay() === 6) start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  return { start, end: new Date(start.getTime() + DUREES_INTERVENTION.DIAGNOSTIC * 60_000) };
}

function reserve(traveeId, camionId, mecanicienId = mechanic.id) {
  const { start, end } = futureSlot();
  return prisma.$transaction((tx) => reserverCreneauDansTransaction(tx, {
    clientId: client.id, camionId, traveeId, mecanicienId,
    typeIntervention: "DIAGNOSTIC", configurationArrivee: "SOLO",
    descriptionPanne: "Test", dateDebut: start, dateFin: end,
    dureeMinutes: DUREES_INTERVENTION.DIAGNOSTIC,
  }), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

test("zone occupée : refus, puis entrée autorisée après sortie", async () => {
  const place = await zone("liberation");
  const first = await enter(trucks[0].id, place.id);
  assert.equal(first.status, 200);
  const firstId = (await first.json()).pointage.id;
  assert.equal((await enter(trucks[1].id, place.id, { confirmerOccupation: true })).status, 409);
  await exit(firstId);
  const second = await enter(trucks[1].id, place.id);
  assert.equal(second.status, 200);
  await exit((await second.json()).pointage.id);
});

test("le directeur général et le réceptionnaire ne peuvent pas pointer", async () => {
  const place = await zone("roles");
  for (const role of ["DIRECTEUR_GENERAL", "RECEPTIONNAIRE"]) {
    const account = await prisma.utilisateurAtelier.create({
      data: { nom: "Test", email: `${role}-${suffix}@example.invalid`, motDePasse: "test", role },
    });
    const sessionToken = await createAtelierToken({ userId: account.id, role });
    const response = await pointage({ action: "ENTRER", camionId: trucks[0].id, zoneId: place.id, estimationMin: 60 }, sessionToken);
    assert.equal(response.status, 403);
  }
});

test("un dossier arrivé peut changer de travée sans prendre une place occupée ou incompatible", async () => {
  const occupied = await prisma.travee.create({ data: { nom: `arrive-occupee-${suffix}`, accepteAttele: true } });
  const incompatible = await prisma.travee.create({ data: { nom: `arrive-solo-${suffix}` } });
  const available = await prisma.travee.create({ data: { nom: `arrive-libre-${suffix}`, accepteAttele: true } });
  const place = await zone("arrive-occupee", occupied.id);
  const first = await enter(trucks[0].id, place.id);
  assert.equal(first.status, 200);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `arrive-${suffix}`, clientId: client.id, camionId: trucks[1].id,
    traveeId: occupied.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test",
    configurationArrivee: "ATTELE", statut: "ARRIVE",
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
  } });
  assert.equal((await assignBay(rdv.id, occupied.id)).status, 409);
  assert.equal((await assignBay(rdv.id, incompatible.id)).status, 409);
  const dg = await prisma.utilisateurAtelier.create({ data: {
    nom: "DG", email: `affect-dg-${suffix}@example.invalid`, motDePasse: "test", role: "DIRECTEUR_GENERAL",
  } });
  const dgToken = await createAtelierToken({ userId: dg.id, role: dg.role });
  assert.equal((await assignBay(rdv.id, available.id, dgToken)).status, 403);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).traveeId, occupied.id);
  assert.equal((await assignBay(rdv.id, available.id)).status, 200);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).traveeId, available.id);
  await exit((await first.json()).pointage.id);
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "CLOTURE" } });
  assert.equal((await assignBay(rdv.id, occupied.id)).status, 409);
});

test("le changement de travée refuse un report réservé et un pointage actif du camion", async () => {
  const currentBay = await prisma.travee.create({ data: { nom: `arrive-courante-${suffix}` } });
  const reservedBay = await prisma.travee.create({ data: { nom: `arrive-report-${suffix}` } });
  const place = await zone("arrive-courante", currentBay.id);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `arrive-report-${suffix}`, clientId: client.id, camionId: trucks[2].id,
    traveeId: currentBay.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "ARRIVE",
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
  } });
  const report = await prisma.reportPlanning.create({ data: {
    sourceKey: `other-${suffix}`, camionId: trucks[0].id, traveeId: reservedBay.id,
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), statut: "RESERVE", motif: "Test",
  } });
  assert.equal((await assignBay(rdv.id, reservedBay.id)).status, 409);
  await prisma.reportPlanning.delete({ where: { id: report.id } });
  const started = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: place.id, estimationMin: 60 });
  assert.equal(started.status, 200);
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "ARRIVE" } });
  assert.equal((await assignBay(rdv.id, reservedBay.id)).status, 409);
  await exit((await started.json()).pointage.id);
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "CLOTURE" } });
});

test("réservation en cours et zones liées à la même travée empêchent une autre entrée", async () => {
  const travee = await prisma.travee.create({ data: { nom: `rdv-${suffix}` } });
  const place = await zone("rdv", travee.id);
  const alias = await zone("alias", travee.id);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({
    data: {
      numeroTicket: `test-${suffix}`, clientId: client.id, camionId: trucks[0].id, traveeId: travee.id,
      typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: new Date(now - 60_000),
      dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
    },
  });
  assert.equal((await enter(trucks[1].id, place.id)).status, 409);
  const own = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: place.id, estimationMin: 60 });
  assert.equal(own.status, 200);
  assert.equal((await enter(trucks[1].id, alias.id)).status, 409);
  await exit((await own.json()).pointage.id);
});

test("réserver une travée occupée est interdit jusqu'à la sortie", async () => {
  const travee = await prisma.travee.create({ data: { nom: `reservation-${suffix}` } });
  const place = await zone("reservation", travee.id);
  const first = await enter(trucks[0].id, place.id);
  assert.equal(first.status, 200);
  await assert.rejects(reserve(travee.id, trucks[1].id), /EMPLACEMENT_OCCUPE/);
  await exit((await first.json()).pointage.id);
  const rdv = await reserve(travee.id, trucks[1].id);
  assert.equal(rdv.traveeId, travee.id);
});

test("un pointage encore ouvert bloque le technicien même après la fin du créneau du dossier", async () => {
  const occupiedBay = await prisma.travee.create({ data: { nom: `tech-occupé-${suffix}` } });
  const freeBay = await prisma.travee.create({ data: { nom: `tech-libre-${suffix}` } });
  const dedicatedMechanic = await prisma.mecanicien.create({ data: { nom: `tech-occupé-${suffix}` } });
  const place = await zone("tech-occupé", occupiedBay.id);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `tech-occupé-${suffix}`, clientId: client.id, camionId: trucks[0].id,
    traveeId: occupiedBay.id, mecanicienId: dedicatedMechanic.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test",
    dateDebut: new Date(now - 7_200_000), dateFin: new Date(now - 3_600_000), dureeMinutes: 60, statut: "EN_COURS",
  } });
  const started = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: place.id, estimationMin: 1 });
  assert.equal(started.status, 200);
  const pointageId = (await started.json()).pointage.id;
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "TERMINE_ATELIER" } });
  await assert.rejects(reserve(freeBay.id, trucks[1].id, dedicatedMechanic.id), /CONFLIT_MECANICIEN/);
  const other = await prisma.rendezVous.create({ data: {
    numeroTicket: `tech-autre-${suffix}`, clientId: client.id, camionId: trucks[1].id, traveeId: freeBay.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "EN_COURS",
    dateDebut: new Date(now - 10_800_000), dateFin: new Date(now - 7_200_000), dureeMinutes: 60,
  } });
  const assignment = new Request("http://localhost/api/sav/rdv/affectation", {
    method: "PATCH", headers: { "content-type": "application/json", cookie: `truckslot_atelier_session=${token}` },
    body: JSON.stringify({ rdvId: other.id, mecanicienId: dedicatedMechanic.id }),
  });
  assert.equal((await affecterTechnicien(assignment)).status, 409);
  await prisma.rendezVous.update({ where: { id: other.id }, data: { statut: "CLOTURE" } });
  await exit(pointageId);
  assert.equal((await reserve(freeBay.id, trucks[1].id, dedicatedMechanic.id)).mecanicienId, dedicatedMechanic.id);
});

test("replanification : intervention dépassée, pointage ouvert et ressources du dossier", async () => {
  const occupiedBay = await prisma.travee.create({ data: { nom: `replanification-occupee-${suffix}` } });
  const freeBay = await prisma.travee.create({ data: { nom: `replanification-libre-${suffix}` } });
  const occupiedMechanic = await prisma.mecanicien.create({ data: { nom: `replanification-occupe-${suffix}` } });
  const freeMechanic = await prisma.mecanicien.create({ data: { nom: `replanification-libre-${suffix}` } });
  const place = await zone("replanification", occupiedBay.id);
  const now = Date.now();
  const active = await prisma.rendezVous.create({ data: {
    numeroTicket: `replanification-actif-${suffix}`, clientId: client.id, camionId: trucks[0].id,
    traveeId: occupiedBay.id, mecanicienId: occupiedMechanic.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "EN_COURS",
    dateDebut: new Date(now - 7_200_000), dateFin: new Date(now - 3_600_000), dureeMinutes: 60,
  } });
  const { start, end } = futureSlot();
  const appointment = await prisma.rendezVous.create({ data: {
    numeroTicket: `replanification-cible-${suffix}`, clientId: client.id, camionId: trucks[1].id,
    traveeId: freeBay.id, mecanicienId: freeMechanic.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "CONFIRME",
    dateDebut: start, dateFin: end, dureeMinutes: 60,
  } });
  const slot = {
    dateDebut: start, dateFin: end, traveeId: freeBay.id,
    mecanicienId: occupiedMechanic.id, dureeMinutes: 60,
  };
  await assert.rejects(replanifierRendezVous(appointment.tokenAnnulation, slot), /CONFLIT_REPLANIFICATION/);
  const slots = await getAvailableSlots({
    date: start, typeIntervention: "DIAGNOSTIC", configurationArrivee: "SOLO",
    excludeRendezVousId: appointment.id,
  });
  assert.ok(slots.length > 0);
  assert.ok(slots.every((item) => item.mecanicienId !== occupiedMechanic.id));

  const started = await pointage({ action: "ENTRER", rendezVousId: active.id, zoneId: place.id, estimationMin: 1 });
  assert.equal(started.status, 200);
  const pointageId = (await started.json()).pointage.id;
  await prisma.rendezVous.update({ where: { id: active.id }, data: { statut: "TERMINE_ATELIER" } });
  await assert.rejects(replanifierRendezVous(appointment.tokenAnnulation, slot), /CONFLIT_REPLANIFICATION/);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: appointment.id } })).mecanicienId, freeMechanic.id);

  const absence = await prisma.indisponibiliteMecanicien.create({ data: {
    mecanicienId: freeMechanic.id, dateDebut: start, dateFin: end, motif: "Test",
  } });
  await assert.rejects(replanifierRendezVous(appointment.tokenAnnulation, { ...slot, mecanicienId: freeMechanic.id }), /RESSOURCE_INDISPONIBLE/);
  await prisma.indisponibiliteMecanicien.delete({ where: { id: absence.id } });
  const otherReport = await prisma.reportPlanning.create({ data: {
    sourceKey: `autre-replanification-${suffix}`, camionId: trucks[2].id, mecanicienId: freeMechanic.id,
    dateDebut: start, dateFin: end, statut: "RESERVE", motif: "Test",
  } });
  await assert.rejects(replanifierRendezVous(appointment.tokenAnnulation, { ...slot, mecanicienId: freeMechanic.id }), /EMPLACEMENT_OCCUPE/);
  await prisma.reportPlanning.delete({ where: { id: otherReport.id } });

  const ownReport = await prisma.reportPlanning.create({ data: {
    sourceKey: `rdv:${appointment.id}`, rendezVousId: appointment.id, camionId: trucks[1].id,
    traveeId: freeBay.id, mecanicienId: freeMechanic.id,
    dateDebut: start, dateFin: end, statut: "RESERVE", motif: "Test",
  } });
  const moved = await replanifierRendezVous(appointment.tokenAnnulation, { ...slot, mecanicienId: freeMechanic.id });
  assert.equal(moved.mecanicienId, freeMechanic.id);

  await prisma.reportPlanning.delete({ where: { id: ownReport.id } });
  await exit(pointageId);
  const reassigned = await replanifierRendezVous(appointment.tokenAnnulation, slot);
  assert.equal(reassigned.mecanicienId, occupiedMechanic.id);
  await prisma.rendezVous.update({ where: { id: appointment.id }, data: { statut: "CLOTURE" } });
});

test("désactivation et absence refusées pour une ressource encore occupée après le créneau", async () => {
  const require = createRequire(import.meta.url);
  const nextHeaders = require("next/headers");
  const nextCache = require("next/cache");
  const originalCookies = nextHeaders.cookies;
  const originalRevalidate = nextCache.revalidatePath;
  nextHeaders.cookies = async () => ({ get: () => ({ value: token }) });
  nextCache.revalidatePath = () => {};
  try {
    const { saveTravee, saveMecanicien, createIndisponibilite } = await import("../src/app/atelier/parametres/actions.ts");
    const bay = await prisma.travee.create({ data: { nom: `desactivation-${suffix}` } });
    const tech = await prisma.mecanicien.create({ data: { nom: `desactivation-${suffix}` } });
    const place = await zone("desactivation", bay.id);
    const now = Date.now();
    const rdv = await prisma.rendezVous.create({ data: {
      numeroTicket: `desactivation-${suffix}`, clientId: client.id, camionId: trucks[0].id,
      traveeId: bay.id, mecanicienId: tech.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test",
      statut: "EN_COURS", dateDebut: new Date(now - 7_200_000),
      dateFin: new Date(now - 3_600_000), dureeMinutes: 60,
    } });
    const bayForm = new FormData();
    bayForm.set("id", bay.id);
    bayForm.set("nom", bay.nom);
    bayForm.set("type", "POSTE");
    const mechanicForm = new FormData();
    mechanicForm.set("id", tech.id);
    mechanicForm.set("nom", tech.nom);
    mechanicForm.set("specialite", tech.specialite);
    const absenceForm = new FormData();
    const { start, end } = futureSlot();
    absenceForm.set("mecanicienId", tech.id);
    absenceForm.set("dateDebut", start.toISOString());
    absenceForm.set("dateFin", end.toISOString());
    absenceForm.set("motif", "Test");
    assert.equal((await saveTravee(bayForm)).ok, false);
    assert.equal((await saveMecanicien(mechanicForm)).ok, false);
    assert.equal((await createIndisponibilite(absenceForm)).ok, false);

    const session = await prisma.pointageZone.create({ data: {
      rendezVousId: rdv.id, camionId: trucks[0].id, zoneId: place.id, utilisateurEntreeId: user.id,
      typeIntervention: "DIAGNOSTIC", estimationInitialeMin: 1, estimationCouranteMin: 1,
    } });
    await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "TERMINE_ATELIER" } });
    assert.equal((await saveTravee(bayForm)).ok, false);
    assert.equal((await saveMecanicien(mechanicForm)).ok, false);
    assert.equal((await createIndisponibilite(absenceForm)).ok, false);

    await prisma.pointageZone.update({ where: { id: session.id }, data: { statut: "CLOTURE", sortieAt: new Date() } });
    const standalone = await prisma.pointageZone.create({ data: {
      camionId: trucks[1].id, zoneId: place.id, utilisateurEntreeId: user.id,
      typeIntervention: "DIAGNOSTIC", estimationInitialeMin: 1, estimationCouranteMin: 1,
    } });
    assert.equal((await saveTravee(bayForm)).ok, false);
    await prisma.pointageZone.update({ where: { id: standalone.id }, data: { statut: "CLOTURE", sortieAt: new Date() } });
    assert.equal((await saveTravee(bayForm)).ok, true);
    assert.equal((await saveMecanicien(mechanicForm)).ok, true);
  } finally {
    nextHeaders.cookies = originalCookies;
    nextCache.revalidatePath = originalRevalidate;
  }
});

test("un rendez-vous futur déjà réservé ne bloque pas une entrée immédiate", async () => {
  const travee = await prisma.travee.create({ data: { nom: `futur-${suffix}` } });
  const place = await zone("futur", travee.id);
  const { start, end } = futureSlot();
  await prisma.rendezVous.create({
    data: {
      numeroTicket: `futur-${suffix}`, clientId: client.id, camionId: trucks[1].id, traveeId: travee.id,
      typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: start,
      dateFin: end, dureeMinutes: DUREES_INTERVENTION.DIAGNOSTIC,
    },
  });
  const response = await enter(trucks[0].id, place.id);
  assert.equal(response.status, 200);
  await exit((await response.json()).pointage.id);
});

test("un déplacement refusé conserve le pointage initial", async () => {
  const firstPlace = await zone("deplacement-origine");
  const target = await zone("deplacement-occupe");
  const first = await enter(trucks[0].id, firstPlace.id);
  const second = await enter(trucks[1].id, target.id);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const firstId = (await first.json()).pointage.id;
  const secondId = (await second.json()).pointage.id;
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    assert.equal((await enter(trucks[0].id, target.id, { transitionPointageId: firstId, motifSortie: "Déplacement" })).status, 409);
    assert.equal(warnings[0][1].zoneDemandeeId, target.id);
    assert.equal(warnings[0][1].conflit.id, secondId);
    assert.equal(warnings[0][1].conflitTechnicien, false);
  } finally {
    console.warn = originalWarn;
  }
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: firstId } })).statut, "EN_COURS");
  await exit(firstId);
  await exit(secondId);
});

test("entrer dans un poste libère l'ancienne affectation de travée sans modifier son occupant", async () => {
  const travee = await prisma.travee.create({ data: { nom: `affectation-${suffix}` } });
  const reservedPlace = await zone("affectation-travee", travee.id);
  const otherPlace = await zone("affectation-poste");
  const occupied = await enter(trucks[1].id, reservedPlace.id);
  assert.equal(occupied.status, 200);
  const { start, end } = futureSlot();
  const rdv = await prisma.rendezVous.create({
    data: {
      numeroTicket: `affectation-${suffix}`, clientId: client.id, camionId: trucks[0].id, traveeId: travee.id,
      typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: start,
      dateFin: end, dureeMinutes: DUREES_INTERVENTION.DIAGNOSTIC,
    },
  });
  const response = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: otherPlace.id, estimationMin: 60 });
  assert.equal(response.status, 200);
  const updated = await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } });
  assert.equal(updated.traveeId, null);
  assert.equal(updated.statut, "EN_COURS_ATELIER");
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: (await occupied.clone().json()).pointage.id } })).statut, "EN_COURS");
  await exit((await response.json()).pointage.id);
  await exit((await occupied.json()).pointage.id);
});

test("l'entrée et le déplacement synchronisent la travée sans bloquer sur l'ancienne occupation", async () => {
  const oldBay = await prisma.travee.create({ data: { nom: `ancienne-${suffix}` } });
  const newBay = await prisma.travee.create({ data: { nom: `nouvelle-${suffix}` } });
  const thirdBay = await prisma.travee.create({ data: { nom: `troisieme-${suffix}` } });
  const oldZone = await zone("ancienne", oldBay.id);
  const newZone = await zone("nouvelle", newBay.id);
  const thirdZone = await zone("troisieme", thirdBay.id);
  const occupant = await enter(trucks[1].id, oldZone.id);
  assert.equal(occupant.status, 200);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `transition-${suffix}`, clientId: client.id, camionId: trucks[0].id,
    traveeId: oldBay.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "ARRIVE",
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
  } });
  const first = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: newZone.id, estimationMin: 60 });
  assert.equal(first.status, 200);
  const firstId = (await first.json()).pointage.id;
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).traveeId, newBay.id);
  const moved = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: thirdZone.id, estimationMin: 60, transitionPointageId: firstId, motifSortie: "Déplacement" });
  assert.equal(moved.status, 200);
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: firstId } })).statut, "CLOTURE");
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).traveeId, thirdBay.id);
  await exit((await moved.json()).pointage.id);
  await exit((await occupant.json()).pointage.id);
});

test("la nouvelle travée ne peut pas écraser une réservation future du créneau du dossier", async () => {
  const oldBay = await prisma.travee.create({ data: { nom: `ancien-creneau-${suffix}` } });
  const newBay = await prisma.travee.create({ data: { nom: `nouveau-creneau-${suffix}` } });
  const newZone = await zone("nouveau-creneau", newBay.id);
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `creneau-a-${suffix}`, clientId: client.id, camionId: trucks[0].id,
    traveeId: oldBay.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "ARRIVE",
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
  } });
  const other = await prisma.rendezVous.create({ data: {
    numeroTicket: `creneau-b-${suffix}`, clientId: client.id, camionId: trucks[1].id,
    traveeId: newBay.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "CONFIRME",
    dateDebut: new Date(now + 1_800_000), dateFin: new Date(now + 7_200_000), dureeMinutes: 90,
  } });
  assert.equal((await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: newZone.id, estimationMin: 60 })).status, 409);
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).traveeId, oldBay.id);
  assert.equal(await prisma.pointageZone.count({ where: { rendezVousId: rdv.id, statut: "EN_COURS" } }), 0);
  await prisma.rendezVous.updateMany({ where: { id: { in: [rdv.id, other.id] } }, data: { statut: "CLOTURE" } });
});

test("le démarrage distingue les conflits de travée et de technicien et journalise leurs paramètres", async () => {
  const bay = await prisma.travee.create({ data: { nom: `demarrage-${suffix}` } });
  const place = await zone("demarrage", bay.id);
  const tech = await prisma.mecanicien.create({ data: { nom: `demarrage-${suffix}` } });
  const now = Date.now();
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `demarrage-${suffix}`, clientId: client.id, camionId: trucks[0].id,
    traveeId: bay.id, mecanicienId: tech.id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "ARRIVE",
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), dureeMinutes: 60,
  } });
  const report = await prisma.reportPlanning.create({ data: {
    sourceKey: `conflict-${suffix}`, camionId: trucks[1].id, mecanicienId: tech.id,
    dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), statut: "RESERVE", motif: "Test",
  } });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    let response = await startIntervention(rdv.id);
    let body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(body.conflitTechnicien, true);
    assert.equal(body.conflitTravee, false);
    assert.match(body.error, /technicien/i);
    assert.doesNotMatch(body.error, /travée/i);
    const log = warnings.at(-1)[1];
    assert.equal(log.rendezVousId, rdv.id);
    assert.equal(log.traveeDemandeeId, bay.id);
    assert.equal(log.technicienId, tech.id);
    assert.equal(log.conflitsTechnicien[0].id, report.id);
    assert.equal(log.conflitsTechnicien[0].dateDebut.getTime(), report.dateDebut.getTime());
    assert.ok(log.debut instanceof Date && log.fin > log.debut);
    response = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: place.id, estimationMin: 60 });
    body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(body.conflitTechnicien, true);
    assert.equal(body.conflitTravee, false);
    assert.match(body.error, /technicien/i);
    assert.equal(warnings.at(-1)[1].conflitsTechnicien[0].id, report.id);

    await prisma.reportPlanning.update({ where: { id: report.id }, data: { traveeId: bay.id, mecanicienId: null } });
    response = await startIntervention(rdv.id);
    body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(body.conflitTravee, true);
    assert.equal(body.conflitTechnicien, false);
    assert.match(body.error, /travée/i);
    await prisma.reportPlanning.update({ where: { id: report.id }, data: { mecanicienId: tech.id } });
    response = await startIntervention(rdv.id);
    body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(body.conflitTravee, true);
    assert.equal(body.conflitTechnicien, true);
    assert.match(body.error, /travée.*technicien/i);
    response = await pointage({ action: "ENTRER", rendezVousId: rdv.id, zoneId: place.id, estimationMin: 60 });
    body = await response.json();
    assert.equal(response.status, 409);
    assert.equal(body.conflitTravee, true);
    assert.equal(body.conflitTechnicien, true);
    assert.match(body.error, /zone.*technicien/i);
    assert.equal(await prisma.pointageZone.count({ where: { rendezVousId: rdv.id, statut: "EN_COURS" } }), 0);
  } finally {
    console.warn = originalWarn;
    await prisma.reportPlanning.delete({ where: { id: report.id } });
  }
  const absence = await prisma.indisponibiliteMecanicien.create({ data: {
    mecanicienId: tech.id, dateDebut: new Date(now - 60_000), dateFin: new Date(now + 3_600_000), motif: "Test",
  } });
  assert.equal((await startIntervention(rdv.id)).status, 409);
  await prisma.indisponibiliteMecanicien.delete({ where: { id: absence.id } });
  assert.equal((await startIntervention(rdv.id)).status, 200);
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "CLOTURE" } });
});

test("deux entrées simultanées ne peuvent pas occuper une même zone", async () => {
  const place = await zone("concurrence");
  const responses = await Promise.all([enter(trucks[0].id, place.id), enter(trucks[1].id, place.id)]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  assert.equal(await prisma.pointageZone.count({ where: { zoneId: place.id, statut: { in: ["EN_COURS", "A_VERIFIER"] } } }), 1);
  const accepted = responses.find((response) => response.status === 200);
  await exit((await accepted.json()).pointage.id);
});

test("deux zones simultanées liées à la même travée ne peuvent pas être occupées", async () => {
  const travee = await prisma.travee.create({ data: { nom: `alias-concurrence-${suffix}` } });
  const firstPlace = await zone("alias-concurrence-a", travee.id);
  const secondPlace = await zone("alias-concurrence-b", travee.id);
  const responses = await Promise.all([enter(trucks[0].id, firstPlace.id), enter(trucks[1].id, secondPlace.id)]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  assert.equal(await prisma.pointageZone.count({ where: { zone: { traveeId: travee.id }, statut: { in: ["EN_COURS", "A_VERIFIER"] } } }), 1);
  await exit((await responses.find((response) => response.status === 200).json()).pointage.id);
});

test("un camion peut déplacer son pointage vers une autre zone de la même travée", async () => {
  const travee = await prisma.travee.create({ data: { nom: `alias-mouvement-${suffix}` } });
  const firstPlace = await zone("alias-mouvement-a", travee.id);
  const secondPlace = await zone("alias-mouvement-b", travee.id);
  const first = await enter(trucks[0].id, firstPlace.id);
  assert.equal(first.status, 200);
  const firstId = (await first.json()).pointage.id;
  const moved = await enter(trucks[0].id, secondPlace.id, { transitionPointageId: firstId, motifSortie: "Déplacement" });
  assert.equal(moved.status, 200);
  assert.equal((await prisma.pointageZone.findUniqueOrThrow({ where: { id: firstId } })).statut, "CLOTURE");
  assert.equal(await prisma.pointageZone.count({ where: { zone: { traveeId: travee.id }, statut: { in: ["EN_COURS", "A_VERIFIER"] } } }), 1);
  await exit((await moved.json()).pointage.id);
});

test("deux réservations simultanées ne peuvent pas prendre le même créneau", async () => {
  const travee = await prisma.travee.create({ data: { nom: `concurrence-${suffix}` } });
  const mechanic1 = await prisma.mecanicien.create({ data: { nom: `concurrence-a-${suffix}` } });
  const mechanic2 = await prisma.mecanicien.create({ data: { nom: `concurrence-b-${suffix}` } });
  const results = await Promise.allSettled([
    reserve(travee.id, trucks[0].id, mechanic1.id),
    reserve(travee.id, trucks[2].id, mechanic2.id),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(await prisma.rendezVous.count({ where: { traveeId: travee.id } }), 1);
});
