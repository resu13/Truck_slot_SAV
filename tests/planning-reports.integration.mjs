import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL doit désigner une base de test locale dédiée.");
const database = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) || database.pathname !== "/planning_test") {
  throw new Error("Les tests exigent la base locale dédiée planning_test.");
}
process.env.DATABASE_URL = databaseUrl;
process.env.DIRECT_URL = databaseUrl;
process.env.TZ = "Africa/Casablanca";
process.env.AUTH_SECRET = "test-secret-uniquement-pour-planning";
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const { NextRequest } = await import("next/server.js");
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { reserverReportsPlanning, assertReportResourcesAvailable, annulerReportsSansPointageActif } = await import("../src/lib/planning-reports.ts");
const { getWorkshopHours, nextWorkshopDay } = await import("../src/lib/workshop-hours.ts");
const { POST: synchroniserPlanning } = await import("../src/modules/sav/actions/appointments.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const suffix = randomUUID();
let clientId;
let syncClientId;
after(async () => {
  for (const id of [clientId, syncClientId].filter(Boolean)) {
    await prisma.reportPlanning.deleteMany({ where: { camion: { clientId: id } } });
    await prisma.pointageZone.deleteMany({ where: { camion: { clientId: id } } });
    await prisma.rendezVous.deleteMany({ where: { clientId: id } });
    await prisma.camion.deleteMany({ where: { clientId: id } });
    await prisma.client.delete({ where: { id } });
  }
  await prisma.zoneAtelier.deleteMany({ where: { nom: suffix } });
  await prisma.travee.deleteMany({ where: { OR: [{ nom: { startsWith: suffix } }, { nom: `sync-${suffix}` }] } });
  await prisma.mecanicien.deleteMany({ where: { OR: [{ nom: { startsWith: suffix } }, { nom: `sync-${suffix}` }] } });
  await prisma.utilisateurAtelier.deleteMany({ where: { email: { in: [`${suffix}@example.invalid`, `dg-${suffix}@example.invalid`, `accueil-${suffix}@example.invalid`] } } });
  await prisma.$disconnect();
});

test("l'ouverture du planning synchronise les suites même sans cron", async (t) => {
  const now = new Date();
  if (!getWorkshopHours(now)) {
    t.skip("Atelier fermé le dimanche.");
    return;
  }
  const client = await prisma.client.create({ data: {
    raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000",
  } });
  syncClientId = client.id;
  const camion = await prisma.camion.create({ data: {
    clientId: client.id, immatriculation: `sync-${suffix}`, marque: "Test", modele: "Test",
  } });
  const bay = await prisma.travee.create({ data: { nom: `sync-${suffix}` } });
  const mechanic = await prisma.mecanicien.create({ data: { nom: `sync-${suffix}` } });
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `sync-${suffix}`, clientId: client.id, camionId: camion.id, traveeId: bay.id, mecanicienId: mechanic.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", statut: "EN_COURS",
    dateDebut: new Date(now.getTime() - 60_000), dateFin: new Date(now.getTime() + 24 * 60 * 60_000), dureeMinutes: 60,
  } });
  const user = await prisma.utilisateurAtelier.create({ data: {
    nom: "Test", email: `accueil-${suffix}@example.invalid`, motDePasse: "test", role: "RECEPTIONNAIRE",
  } });
  const dg = await prisma.utilisateurAtelier.create({ data: {
    nom: "Test", email: `dg-${suffix}@example.invalid`, motDePasse: "test", role: "DIRECTEUR_GENERAL",
  } });
  const token = await createAtelierToken({ userId: user.id, role: user.role });
  const dgToken = await createAtelierToken({ userId: dg.id, role: dg.role });
  const request = (cookie) => new NextRequest("http://localhost/api/sav/rdv", {
    method: "POST", headers: cookie ? { cookie } : {},
  });
  assert.equal((await workAsyncStorage.run({ forceStatic: true }, () => synchroniserPlanning(request()))).status, 401);
  assert.equal((await workAsyncStorage.run({ forceStatic: true }, () => synchroniserPlanning(request(`truckslot_atelier_session=${dgToken}`)))).status, 403);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(791631, 441)`;
    const busy = await reserverReportsPlanning(now);
    assert.equal(busy.dejaEnCours, true);
    const response = await workAsyncStorage.run({ forceStatic: true }, () =>
      synchroniserPlanning(request(`truckslot_atelier_session=${token}`))
    );
    assert.equal(response.status, 202);
  });
  const response = await workAsyncStorage.run({ forceStatic: true }, () =>
    synchroniserPlanning(request(`truckslot_atelier_session=${token}`))
  );
  assert.equal(response.status, 200);
  assert.equal((await reserverReportsPlanning(now)).dejaEnCours, false);
  const target = nextWorkshopDay(now);
  const report = await prisma.reportPlanning.findUniqueOrThrow({
    where: { sourceKey_dateDebut: { sourceKey: `rdv:${rdv.id}`, dateDebut: target.debut } },
  });
  assert.equal(report.statut, "RESERVE");
  assert.equal(report.mecanicienId, mechanic.id);
  assert.equal(report.traveeId, bay.id);
  assert.equal(report.dateFin.getTime(), target.fin.getTime());
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "CLOTURE" } });
  await prisma.travee.update({ where: { id: bay.id }, data: { estActive: false } });
  await prisma.mecanicien.update({ where: { id: mechanic.id }, data: { estActif: false } });
});

test("reports : samedi vers lundi, conflits, absences, dossier bloqué et libération", async () => {
  const saturday = new Date(2030, 0, 5, 12, 15);
  assert.equal(saturday.getDay(), 6);
  const monday = nextWorkshopDay(saturday);
  assert.equal(monday.debut.getDay(), 1);
  assert.equal(monday.debut.getHours(), 8);
  assert.equal(monday.fin.getHours(), 18);
  const friday = new Date(2030, 0, 4, 17, 15);
  const saturdayHours = nextWorkshopDay(friday);
  assert.equal(saturdayHours.debut.getDay(), 6);
  assert.equal(saturdayHours.debut.getHours(), 8);
  assert.equal(saturdayHours.fin.getHours(), 13);

  const client = await prisma.client.create({ data: {
    raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000",
  } });
  clientId = client.id;
  const trucks = await Promise.all(["a", "b", "c"].map((id) => prisma.camion.create({ data: {
    clientId: client.id, immatriculation: `${suffix}-${id}`, marque: "Test", modele: "Test",
  } })));
  const bays = await Promise.all(["a", "b"].map((id) => prisma.travee.create({ data: {
    nom: `${suffix}-${id}`, accepteAttele: id === "b",
  } })));
  const techs = await Promise.all(["a", "b"].map((id) => prisma.mecanicien.create({ data: { nom: `${suffix}-${id}` } })));
  const zone = await prisma.zoneAtelier.create({ data: { nom: suffix, type: "TRAVEE", traveeId: bays[0].id } });
  const user = await prisma.utilisateurAtelier.create({ data: {
    nom: "Test", email: `${suffix}@example.invalid`, motDePasse: "test", role: "CHEF_ATELIER",
  } });
  const start = new Date(2030, 0, 5, 9);
  const end = new Date(2030, 0, 5, 10);
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `active-${suffix}`, clientId: client.id, camionId: trucks[0].id, traveeId: bays[0].id,
    mecanicienId: techs[0].id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test",
    dateDebut: start, dateFin: end, dureeMinutes: 60, statut: "EN_COURS",
  } });
  const pointage = await prisma.pointageZone.create({ data: {
    rendezVousId: rdv.id, camionId: trucks[0].id, zoneId: zone.id, utilisateurEntreeId: user.id,
    typeIntervention: "DIAGNOSTIC", estimationInitialeMin: 60, estimationCouranteMin: 60, entreeAt: start,
  } });
  const booked = await prisma.rendezVous.create({ data: {
    numeroTicket: `booked-${suffix}`, clientId: client.id, camionId: trucks[1].id, traveeId: bays[0].id,
    mecanicienId: techs[0].id, typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test",
    dateDebut: monday.debut, dateFin: new Date(monday.debut.getTime() + 60 * 60_000), dureeMinutes: 60,
  } });
  const findReport = () => prisma.reportPlanning.findUniqueOrThrow({
    where: { sourceKey_dateDebut: { sourceKey: `rdv:${rdv.id}`, dateDebut: monday.debut } },
  });
  const morning = new Date(2030, 0, 5, 10, 15);
  await prisma.pointageZone.update({ where: { id: pointage.id }, data: { estimationCouranteMin: 300 } });
  await reserverReportsPlanning(morning);
  assert.equal((await findReport()).statut, "A_PLANIFIER");
  await prisma.pointageZone.update({ where: { id: pointage.id }, data: { estimationCouranteMin: 60 } });
  await reserverReportsPlanning(morning);
  assert.equal((await findReport()).statut, "ANNULE");
  await reserverReportsPlanning(saturday);
  assert.equal((await findReport()).statut, "A_PLANIFIER");
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: booked.id } })).statut, "CONFIRME");

  await prisma.rendezVous.update({ where: { id: booked.id }, data: { statut: "ANNULE" } });
  const absence = await prisma.indisponibiliteMecanicien.create({ data: {
    mecanicienId: techs[0].id, dateDebut: monday.debut, dateFin: monday.fin, motif: "Test",
  } });
  await prisma.mecanicien.update({ where: { id: techs[1].id }, data: { estDisponible: false } });
  await reserverReportsPlanning(saturday);
  assert.equal((await findReport()).statut, "A_PLANIFIER");
  await prisma.indisponibiliteMecanicien.delete({ where: { id: absence.id } });
  await prisma.mecanicien.update({ where: { id: techs[1].id }, data: { estDisponible: true } });
  await reserverReportsPlanning(saturday);
  const report = await findReport();
  assert.equal(report.statut, "RESERVE");
  assert.equal(report.traveeId, bays[0].id);
  assert.equal(report.mecanicienId, techs[0].id);
  assert.equal(report.dateFin.getTime(), monday.fin.getTime());
  assert.equal((await prisma.rendezVous.findUniqueOrThrow({ where: { id: rdv.id } })).dateDebut.getTime(), start.getTime());
  await assert.rejects(prisma.$transaction((tx) => assertReportResourcesAvailable(
    tx, monday.debut, monday.fin, { traveeId: bays[0].id, camionId: trucks[2].id },
  )), /EMPLACEMENT_OCCUPE/);
  await prisma.$transaction((tx) => assertReportResourcesAvailable(
    tx, monday.debut, monday.fin, { traveeId: bays[0].id, camionId: trucks[0].id, rendezVousId: rdv.id },
  ));

  const blocked = await prisma.rendezVous.create({ data: {
    numeroTicket: `blocked-${suffix}`, clientId: client.id, camionId: trucks[2].id, traveeId: bays[0].id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", configurationArrivee: "ATTELE",
    dateDebut: start, dateFin: end, dureeMinutes: 60,
  } });
  await reserverReportsPlanning(saturday);
  const blockedReport = await prisma.reportPlanning.findUniqueOrThrow({
    where: { sourceKey_dateDebut: { sourceKey: `rdv:${blocked.id}`, dateDebut: monday.debut } },
  });
  assert.equal(blockedReport.statut, "RESERVE");
  assert.equal(blockedReport.traveeId, bays[1].id);
  assert.equal(blockedReport.mecanicienId, techs[1].id);
  const simultaneous = await Promise.allSettled([
    reserverReportsPlanning(saturday), reserverReportsPlanning(saturday),
  ]);
  assert.ok(simultaneous.every((result) => result.status === "fulfilled"));
  assert.equal(await prisma.reportPlanning.count({
    where: { sourceKey: `rdv:${blocked.id}`, dateDebut: monday.debut, statut: { not: "ANNULE" } },
  }), 1);

  await prisma.$transaction((tx) => annulerReportsSansPointageActif(tx, rdv.id, saturday));
  assert.equal((await findReport()).statut, "RESERVE");
  await prisma.pointageZone.update({ where: { id: pointage.id }, data: { statut: "CLOTURE", sortieAt: saturday } });
  await prisma.rendezVous.update({ where: { id: rdv.id }, data: { statut: "CLOTURE" } });
  await prisma.$transaction((tx) => annulerReportsSansPointageActif(tx, rdv.id, saturday));
  assert.equal((await findReport()).statut, "ANNULE");
});
