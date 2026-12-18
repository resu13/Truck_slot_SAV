import assert from "node:assert/strict";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-only-for-appointment-order-number";

const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { PATCH } = await import("../src/modules/sav/actions/appointment-order-number.ts");

let updated;
prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id,
  nom: "Compte atelier",
  email: "atelier@example.invalid",
  role: where.id,
  actif: true,
});
prisma.rendezVous.update = async ({ where, data }) => {
  updated = { ...where, ...data };
  return updated;
};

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

test("le réceptionnaire peut enregistrer et effacer le numéro OR du dossier", async () => {
  updated = undefined;
  const response = await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroBonCommande: " OR-2026-42 " });
  assert.equal(response.status, 200);
  assert.deepEqual(updated, { id: "rdv-1", numeroBonCommande: "OR-2026-42" });

  await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroBonCommande: "   " });
  assert.equal(updated.numeroBonCommande, null);
});

test("la modification exige une session atelier autorisée et limite le numéro à 100 caractères", async () => {
  assert.equal((await patch(null, { rdvId: "rdv-1", numeroBonCommande: "OR-1" })).status, 401);
  assert.equal((await patch("DIRECTEUR_GENERAL", { rdvId: "rdv-1", numeroBonCommande: "OR-1" })).status, 403);
  assert.equal((await patch("RECEPTIONNAIRE", { rdvId: "rdv-1", numeroBonCommande: "x".repeat(101) })).status, 400);
});
