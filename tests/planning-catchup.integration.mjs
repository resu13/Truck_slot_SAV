import assert from "node:assert/strict";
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
const { prisma } = await import("../src/lib/prisma.ts");
const { reserverReportsPlanning } = await import("../src/lib/planning-reports.ts");
const suffix = randomUUID();
let clientId;
after(async () => {
  if (clientId) {
    await prisma.reportPlanning.deleteMany({ where: { camion: { clientId } } });
    await prisma.pointageZone.deleteMany({ where: { camion: { clientId } } });
    await prisma.rendezVous.deleteMany({ where: { clientId } });
    await prisma.camion.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
  }
  await prisma.zoneAtelier.deleteMany({ where: { nom: { startsWith: suffix } } });
  await prisma.travee.deleteMany({ where: { nom: { startsWith: suffix } } });
  await prisma.mecanicien.deleteMany({ where: { nom: { startsWith: suffix } } });
  await prisma.utilisateurAtelier.deleteMany({ where: { email: `${suffix}@example.invalid` } });
  await prisma.$disconnect();
});

test("reprise après interruption jusqu'au lundi, idempotence et protection des régularisations", async () => {
  const friday = new Date(2030, 0, 4, 15);
  const saturday = new Date(2030, 0, 5, 12, 15);
  const monday = new Date(2030, 0, 7, 10);
  await reserverReportsPlanning(friday);
  const client = await prisma.client.create({ data: {
    raisonSociale: "Test", gestionnaireNom: "Test", gestionnaireEmail: "test@example.invalid", gestionnaireTel: "000",
  } });
  clientId = client.id;
  const trucks = await Promise.all(["a", "b"].map((id) => prisma.camion.create({ data: {
    clientId, immatriculation: `${suffix}-${id}`, marque: "Test", modele: "Test",
  } })));
  const bay = await prisma.travee.create({ data: { nom: suffix } });
  const technician = await prisma.mecanicien.create({ data: { nom: suffix } });
  const zone = await prisma.zoneAtelier.create({ data: { nom: suffix, type: "TRAVEE", traveeId: bay.id } });
  const user = await prisma.utilisateurAtelier.create({ data: {
    nom: "Test", email: `${suffix}@example.invalid`, motDePasse: "test", role: "CHEF_ATELIER",
  } });
  const start = new Date(2030, 0, 4, 16);
  const end = new Date(2030, 0, 4, 17);
  const rdv = await prisma.rendezVous.create({ data: {
    numeroTicket: `active-${suffix}`, clientId, camionId: trucks[0].id, traveeId: bay.id, mecanicienId: technician.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: start, dateFin: end, dureeMinutes: 60, statut: "EN_COURS",
  } });
  await prisma.pointageZone.create({ data: {
    rendezVousId: rdv.id, camionId: trucks[0].id, zoneId: zone.id, utilisateurEntreeId: user.id,
    typeIntervention: "DIAGNOSTIC", estimationInitialeMin: 60, estimationCouranteMin: 60, entreeAt: start,
  } });
  const blocked = await prisma.rendezVous.create({ data: {
    numeroTicket: `bloque-${suffix}`, clientId, camionId: trucks[1].id, traveeId: bay.id,
    typeIntervention: "DIAGNOSTIC", descriptionPanne: "Test", dateDebut: start, dateFin: end, dureeMinutes: 60, statut: "ARRIVE",
  } });
  const result = await reserverReportsPlanning(saturday);
  assert.equal(result.rattrapes, 2);
  const saturdayStart = new Date(2030, 0, 5, 8);
  const saturdayEnd = new Date(2030, 0, 5, 13);
  const reports = () => prisma.reportPlanning.findMany({ where: { camion: { clientId } }, orderBy: { dateDebut: "asc" } });
  let all = await reports();
  const recovered = all.find((item) => item.sourceKey === `rdv:${rdv.id}` && item.dateDebut.getTime() === saturdayStart.getTime());
  assert.equal(recovered.statut, "RESERVE");
  assert.equal(recovered.dateFin.getTime(), saturdayEnd.getTime());
  assert.equal(recovered.mecanicienId, technician.id);
  assert.equal(all.find((item) => item.sourceKey === `rdv:${blocked.id}` && item.dateDebut.getTime() === saturdayStart.getTime()).statut, "A_PLANIFIER");
  await prisma.reportPlanning.update({ where: { id: recovered.id }, data: { statut: "ANNULE", motif: "Régularisation manuelle" } });
  const mondayStart = new Date(2030, 0, 7, 8);
  const mondayInitial = all.find((item) => item.sourceKey === `rdv:${rdv.id}` && item.dateDebut.getTime() === mondayStart.getTime());
  await prisma.reportPlanning.update({ where: { id: mondayInitial.id }, data: { statut: "ANNULE", motif: "Régularisation lundi" } });
  await Promise.allSettled([reserverReportsPlanning(saturday), reserverReportsPlanning(saturday)]);
  await reserverReportsPlanning(saturday);
  assert.equal((await prisma.reportPlanning.findUniqueOrThrow({ where: { id: recovered.id } })).motif, "Régularisation manuelle");
  assert.equal((await prisma.reportPlanning.findUniqueOrThrow({ where: { id: mondayInitial.id } })).statut, "ANNULE");
  const extraTruck = await prisma.camion.create({ data: {
    clientId, immatriculation: `${suffix}-c`, marque: "Test", modele: "Test",
  } });
  const extraBay = await prisma.travee.create({ data: { nom: `${suffix}-extra` } });
  const extraTech = await prisma.mecanicien.create({ data: { nom: `${suffix}-extra` } });
  const extraZone = await prisma.zoneAtelier.create({ data: { nom: `${suffix}-extra`, type: "TRAVEE", traveeId: extraBay.id } });
  await prisma.pointageZone.create({ data: {
    camionId: extraTruck.id, zoneId: extraZone.id, utilisateurEntreeId: user.id,
    typeIntervention: "URGENCE", estimationInitialeMin: 15, estimationCouranteMin: 15,
    entreeAt: new Date(2030, 0, 5, 12, 30),
  } });
  const resumed = await reserverReportsPlanning(monday);
  assert.ok(resumed.rattrapes >= 1);
  await reserverReportsPlanning(monday);
  all = await reports();
  const mondayEnd = new Date(2030, 0, 7, 18);
  assert.equal(all.filter((item) => item.sourceKey === `rdv:${rdv.id}` && item.dateDebut.getTime() === mondayStart.getTime()).length, 1);
  const mondayReport = all.find((item) => item.sourceKey === `rdv:${rdv.id}` && item.dateDebut.getTime() === mondayStart.getTime());
  assert.equal(mondayReport.dateFin.getTime(), mondayEnd.getTime());
  const unplanned = all.find((item) => item.sourceKey === `camion:${extraTruck.id}` && item.dateDebut.getTime() === mondayStart.getTime());
  assert.equal(unplanned.statut, "RESERVE");
  assert.equal(unplanned.traveeId, extraBay.id);
  assert.equal(unplanned.mecanicienId, extraTech.id);
  assert.equal(all.some((item) => item.dateDebut.getDay() === 0), false);
  assert.equal(all.some((item) => item.dateDebut < saturdayStart), false);
  const checkpoint = await prisma.$queryRaw`SELECT "derniereReussite" FROM "ReportPlanningCheckpoint" WHERE id = 1`;
  assert.equal(checkpoint[0].derniereReussite.getTime(), monday.getTime());
  const toleratedClockSkew = await reserverReportsPlanning(new Date(monday.getTime() - 30 * 60_000));
  assert.equal(toleratedClockSkew.evalueJusqua.getTime(), monday.getTime() - 30 * 60_000);
  const checkpointAfterSkew = await prisma.$queryRaw`SELECT "derniereReussite" FROM "ReportPlanningCheckpoint" WHERE id = 1`;
  assert.equal(checkpointAfterSkew[0].derniereReussite.getTime(), monday.getTime());
  await assert.rejects(reserverReportsPlanning(saturday), /HORLOGE_PLANNING_INVALIDE/);
  const afterFailure = await prisma.$queryRaw`SELECT "derniereReussite" FROM "ReportPlanningCheckpoint" WHERE id = 1`;
  assert.equal(afterFailure[0].derniereReussite.getTime(), monday.getTime());
});
