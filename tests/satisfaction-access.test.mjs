import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import Module, { createRequire } from "node:module";
import { test } from "node:test";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies.js";

globalThis.AsyncLocalStorage = AsyncLocalStorage;
process.env.AUTH_SECRET = "test-secret-only-for-satisfaction-access";

const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { workUnitAsyncStorage } = await import("next/dist/server/app-render/work-unit-async-storage.external.js");
const { prisma } = await import("../src/lib/prisma.ts");
const { createAtelierToken } = await import("../src/lib/auth/atelier-token.ts");
const resolveFilename = Module._resolveFilename;
const serverOnlyEmpty = createRequire(import.meta.url).resolve("next/dist/compiled/server-only/empty");
Module._resolveFilename = function (request, ...args) {
  return request === "server-only" ? serverOnlyEmpty : resolveFilename.call(this, request, ...args);
};
const { POST } = await import("../src/app/api/satisfaction/route.ts");
const { soumettreEnqueteAction } = await import("../src/app/rdv/[token]/actions.ts");
const { default: GestionRdvPage } = await import("../src/app/rdv/[token]/page.tsx");
const { default: SatisfactionPage } = await import("../src/app/satisfaction/[token]/page.tsx");
Module._resolveFilename = resolveFilename;

const answers = {
  noteGlobale: 5,
  noteAccueil: 4,
  noteDelai: 4,
  noteQualiteIntervention: 5,
  recommandeAtelier: true,
  commentaire: null,
};
const rdv = {
  id: "rdv-1",
  statut: "PRET_RETRAIT",
  dateDebut: new Date("2030-01-01T08:00:00Z"),
  dateFin: new Date("2030-01-01T10:00:00Z"),
  enqueteSatisfaction: null,
};
let saved = 0;
prisma.utilisateurAtelier.findUnique = async ({ where }) => ({
  id: where.id, nom: "Atelier", email: "atelier@example.invalid", role: where.id, actif: true,
});
prisma.rendezVous.findUnique = async () => rdv;
prisma.enqueteSatisfaction.create = async ({ data }) => {
  saved += 1;
  return { ...data, id: "survey-1", soumisLe: new Date("2030-01-01T10:00:00Z") };
};

function inRequest(cookie, fn) {
  const headers = new Headers(cookie ? { cookie } : {});
  return workAsyncStorage.run({ route: "/rdv/[token]" }, () =>
    workUnitAsyncStorage.run({ type: "request", phase: "render", cookies: new RequestCookies(headers) }, fn)
  );
}

function form() {
  const data = new FormData();
  data.set("token", "lien-client");
  for (const [key, value] of Object.entries(answers)) {
    if (value !== null) data.set(key, String(value));
  }
  return data;
}

async function api(cookie) {
  return POST(new Request("http://localhost/api/satisfaction", {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ token: "lien-client", ...answers }),
  }));
}

async function clientPage(cookie) {
  const page = GestionRdvPage({ params: Promise.resolve({ token: "lien-client" }) });
  const content = page.props.children[1].props.children;
  return inRequest(cookie, () => content.type(content.props));
}

test("le formulaire et les deux voies d'envoi sont réservés au client", async () => {
  const token = await createAtelierToken({ userId: "CHEF_ATELIER", role: "CHEF_ATELIER" });
  const cookie = `truckslot_atelier_session=${token}`;
  saved = 0;
  assert.equal((await clientPage(cookie)).props.peutRepondreEnquete, false);
  assert.equal((await api(cookie)).status, 403);
  const action = await inRequest(cookie, () => soumettreEnqueteAction({ status: "idle" }, form()));
  assert.equal(action.status, "error");
  const redirect = SatisfactionPage({ params: Promise.resolve({ token: "lien-client" }) }).props.children;
  await assert.rejects(inRequest(cookie, () => redirect.type(redirect.props)), (error) =>
    error.digest?.startsWith("NEXT_REDIRECT;") && error.digest.includes("/sav/rdv")
  );
  assert.equal(saved, 0);
});

test("un client avec son lien conserve l'accès au formulaire et peut répondre", async () => {
  saved = 0;
  assert.equal((await clientPage()).props.peutRepondreEnquete, true);
  assert.equal((await api()).status, 201);
  const action = await inRequest(undefined, () => soumettreEnqueteAction({ status: "idle" }, form()));
  assert.equal(action.status, "success");
  assert.equal(saved, 2);
});
