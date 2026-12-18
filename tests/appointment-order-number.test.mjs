import assert from "node:assert/strict";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-only-for-appointment-order-number";

const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { PATCH } = await import("../src/modules/sav/actions/appointment-order-number.ts");

let current;
let audits;
let writes;
prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id,
  nom: "Compte atelier",
  email: "atelier@example.invalid",
  role: where.id,
  actif: true,
});
prisma.rendezVous.findUnique = async () => ({ id: "rdv-1", numeroOR: current });
prisma.rendezVous.update = async ({ where, data }) => {
  writes++;
  current = data.numeroOR;
  assert.ok(data.orRenseigneAt instanceof Date);
  assert.equal(data.orRenseigneParId, "RECEPTIONNAIRE");
  return { ...where, numeroOR: current };
};
prisma.historiqueNumeroOR.create = async ({ data }) => { audits.push(data); };
prisma.$transaction = async (callback) => callback(prisma);

async function patch(role, body) {
  const headers = new Headers({ "content-type": "application/json" });
  if (role) {
    const token = await createAtelierToken({ userId: role, role });
    headers.set("cookie", `truckslot_atelier_session=${token}`);
  }
  return PATCH(new Request("http://localhost/api/sav/rdv/numero-or", {
    method: "PATCH",
    headers,
    body: JSON.stringify(body),
  }));
}

test("l'OR est normalisé et sa modification exige un motif tracé", async () => {
  current = null;
  audits = [];
  writes = 0;
  const response = await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroOR: " OR-2026-42 " });
  assert.equal(response.status, 200);
  assert.equal(current, "OR-2026-42");
  assert.equal((await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroOR: "   " })).status, 400);
  assert.equal((await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroOR: "OR-2" })).status, 400);
  assert.equal(writes, 1);
  assert.equal((await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroBonCommande: " OR-2 ", motif: "Correction" })).status, 200);
  assert.equal(current, "OR-2");
  assert.equal(audits[1].ancienneValeur, "OR-2026-42");
  assert.equal(audits[1].nouvelleValeur, "OR-2");
  assert.equal(audits[1].motif, "Correction");
});

test("la modification exige une session atelier autorisée et limite le numéro à 100 caractères", async () => {
  assert.equal((await patch(null, { rdvId: "rdv-1", numeroBonCommande: "OR-1" })).status, 401);
  assert.equal((await patch("DIRECTEUR_GENERAL", { rdvId: "rdv-1", numeroBonCommande: "OR-1" })).status, 403);
  assert.equal((await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroBonCommande: "x".repeat(101) })).status, 400);
  assert.equal(writes, 2);
});
