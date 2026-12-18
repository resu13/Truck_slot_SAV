import assert from "node:assert/strict";
import { test } from "node:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies.js";

globalThis.AsyncLocalStorage = AsyncLocalStorage;
process.env.AUTH_SECRET = "test-secret-only-for-bon-sortie-access";

const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { workUnitAsyncStorage } = await import("next/dist/server/app-render/work-unit-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const { default: BonSortiePage } = await import("../src/app/rdv/[token]/bon-sortie/page.tsx");

let queries = 0;
prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id,
  nom: "Compte atelier",
  email: "atelier@example.invalid",
  role: where.id === "inactif" ? "CHEF_ATELIER" : where.id,
  actif: where.id !== "inactif",
});
prisma.rendezVous.findUnique = async () => {
  queries += 1;
  return {
    id: "rdv-1",
    numeroTicket: "SAV-123",
    dateDebut: new Date("2030-01-01T08:00:00Z"),
    updatedAt: new Date("2030-01-01T10:00:00Z"),
    typeIntervention: "DIAGNOSTIC",
    configurationArrivee: "SOLO",
    dureeMinutes: 120,
    descriptionPanne: "Contrôle",
    client: { raisonSociale: "Client", gestionnaireNom: "Contact", gestionnaireTel: "0123456789" },
    camion: { immatriculation: "TEST-123", marque: "MAN", modele: "TGX", kilometrage: 100 },
    travee: null,
    mecanicien: null,
  };
};

async function openBon(cookie) {
  const headers = new Headers(cookie ? { cookie } : {});
  const params = Promise.resolve({ token: "lien-client" });
  const content = BonSortiePage({ params }).props.children;
  return workAsyncStorage.run({ route: "/rdv/[token]/bon-sortie" }, () =>
    workUnitAsyncStorage.run({ type: "request", phase: "render", cookies: new RequestCookies(headers) }, () =>
      content.type(content.props)
    )
  );
}

test("un lien client seul ne permet pas de consulter le bon de sortie", async () => {
  queries = 0;
  await assert.rejects(openBon(), (error) => error.digest?.startsWith("NEXT_REDIRECT;") && error.digest.includes("/atelier/login"));
  assert.equal(queries, 0);
});

test("un compte atelier valide peut ouvrir le bon", async () => {
  const token = await createAtelierToken({ userId: "CHEF_ATELIER", role: "CHEF_ATELIER" });
  queries = 0;
  const result = await openBon(`truckslot_atelier_session=${token}`);
  assert.ok(result);
  assert.equal(queries, 1);
});

test("une session invalide ou un compte désactivé ne donne pas accès au bon", async () => {
  const token = await createAtelierToken({ userId: "inactif", role: "CHEF_ATELIER" });
  queries = 0;
  for (const cookie of ["truckslot_atelier_session=invalide", `truckslot_atelier_session=${token}`]) {
    await assert.rejects(openBon(cookie), (error) => error.digest?.startsWith("NEXT_REDIRECT;") && error.digest.includes("/atelier/login"));
  }
  assert.equal(queries, 0);
});
