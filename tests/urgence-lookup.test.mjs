import assert from "node:assert/strict";
import { test } from "node:test";

process.env.AUTH_SECRET = "test-secret-only-for-emergency-lookup";

const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { GET } = await import("../src/app/api/sav/rdv/urgence/camion/[immat]/route.ts");
const { GET: publicLookup } = await import("../src/app/api/camion/[immat]/route.ts");

const client = {
  id: "client-1",
  raisonSociale: "Example",
  typeContrat: "HORS_GARANTIE",
  ice: null,
  gestionnaireNom: "Contact",
  gestionnaireEmail: "contact@example.invalid",
  gestionnaireTel: "0123456789",
  chauffeurNom: null,
  chauffeurTel: null,
};
const vehicle = {
  id: "truck-1",
  immatriculation: "TEST-123",
  vin: null,
  marque: "MAN",
  modele: "TGX",
  kilometrage: 100,
  longueurType: "SOLO",
  client,
};

prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id,
  nom: "Test",
  email: "staff@example.invalid",
  role: where.id,
  actif: true,
});
prisma.camion.findFirst = async ({ where, select }) => {
  if (where.immatriculation.equals !== vehicle.immatriculation) return null;
  const result = {};
  for (const [field, selection] of Object.entries(select)) {
    result[field] = field === "client"
      ? Object.fromEntries(Object.keys(selection.select).map((key) => [key, client[key]]))
      : vehicle[field];
  }
  return result;
};

async function lookup(role, immat = "test-123") {
  const headers = {};
  if (role) {
    const token = await createAtelierToken({ userId: role, role });
    headers.cookie = `truckslot_atelier_session=${token}`;
  }
  return GET(new Request("http://localhost", { headers }), {
    params: Promise.resolve({ immat }),
  });
}

test("emergency lookup requires an authorized workshop user", async () => {
  assert.equal((await lookup(null)).status, 401);
  assert.equal((await lookup("DIRECTEUR_GENERAL")).status, 403);
});

test("emergency lookup returns the contact fields and handles unknown vehicles", async () => {
  const response = await lookup("RECEPTIONNAIRE");
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.found, true);
  assert.equal(data.camion.marque, "MAN");
  assert.deepEqual(data.client, {
    raisonSociale: client.raisonSociale,
    ice: client.ice,
    gestionnaireNom: client.gestionnaireNom,
    gestionnaireEmail: client.gestionnaireEmail,
    gestionnaireTel: client.gestionnaireTel,
    chauffeurNom: client.chauffeurNom,
    chauffeurTel: client.chauffeurTel,
  });
  assert.deepEqual(await (await lookup("RECEPTIONNAIRE", "unknown")).json(), { found: false });
});

test("public lookup does not expose contact fields", async () => {
  const response = await publicLookup(new Request("http://localhost"), {
    params: Promise.resolve({ immat: "TEST-123" }),
  });
  const data = await response.json();
  assert.deepEqual(data.client, {
    id: client.id,
    raisonSociale: client.raisonSociale,
    typeContrat: client.typeContrat,
  });
});
