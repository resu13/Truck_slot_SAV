import { Prisma } from "@prisma/client";
import { z } from "zod";

export const GAMMES_MAN = ["TGX", "TGS", "TGM", "TGL", "TGE"] as const;
export const HISTORIQUE_PAGE_SIZE = 25;

const statutValues = [
  "TOUS",
  "CONFIRME",
  "ARRIVE",
  "EN_COURS",
  "PRET_RETRAIT",
  "CLOTURE",
  "ANNULE",
] as const;
const contratValues = [
  "TOUS",
  "GARANTIE_CONSTRUCTEUR",
  "CONTRAT_SERVICECARE",
  "HORS_GARANTIE",
] as const;
const configurationValues = ["TOUS", "SOLO", "ATTELE"] as const;

export type HistoriqueFilters = {
  q: string;
  dateDebut: string;
  dateFin: string;
  statut: (typeof statutValues)[number];
  priseEnCharge: (typeof contratValues)[number];
  gamme: (typeof GAMMES_MAN)[number] | "TOUS";
  configuration: (typeof configurationValues)[number];
  page: number;
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Date invalide.");

const filtersSchema = z.object({
  q: z.string().trim().max(120).default(""),
  dateDebut: z.union([dateOnlySchema, z.literal("")]).default(""),
  dateFin: z.union([dateOnlySchema, z.literal("")]).default(""),
  statut: z.enum(statutValues).default("TOUS"),
  priseEnCharge: z.enum(contratValues).default("TOUS"),
  gamme: z.enum(["TOUS", ...GAMMES_MAN]).default("TOUS"),
  configuration: z.enum(configurationValues).default("TOUS"),
  page: z.number().int().min(1).max(100_000).default(1),
}).superRefine((value, context) => {
  if (value.dateDebut && value.dateFin && value.dateDebut > value.dateFin) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dateFin"],
      message: "La date de fin doit être postérieure ou égale à la date de début.",
    });
  }
});

function firstValue(value: string | string[] | null | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

export function parseHistoriqueFilters(
  params: URLSearchParams | SearchParamsRecord
): { success: true; data: HistoriqueFilters } | { success: false; message: string } {
  const get = (key: string) => {
    if (params instanceof URLSearchParams) return params.get(key) ?? undefined;
    return firstValue(params[key]);
  };
  const rawPage = get("page");
  const parsed = filtersSchema.safeParse({
    q: get("q"),
    dateDebut: get("dateDebut") ?? "",
    dateFin: get("dateFin") ?? "",
    statut: get("statut") ?? "TOUS",
    priseEnCharge: get("priseEnCharge") ?? "TOUS",
    gamme: get("gamme") ?? "TOUS",
    configuration: get("configuration") ?? "TOUS",
    page: rawPage ? Number(rawPage) : 1,
  });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Filtres invalides." };
  }
  return { success: true, data: parsed.data };
}

function dateBounds(value: HistoriqueFilters): { gte?: Date; lt?: Date } | undefined {
  if (!value.dateDebut && !value.dateFin) return undefined;
  const bounds: { gte?: Date; lt?: Date } = {};
  if (value.dateDebut) bounds.gte = casablancaStartOfDate(value.dateDebut);
  if (value.dateFin) {
    const [year, month, day] = value.dateFin.split("-").map(Number);
    const followingDate = new Date(Date.UTC(year, month - 1, day + 1));
    const followingDateValue = followingDate.toISOString().slice(0, 10);
    bounds.lt = casablancaStartOfDate(followingDateValue);
  }
  return bounds;
}

function casablancaStartOfDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  const utcMidnight = Date.UTC(year, month - 1, day);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMidnight));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  const representedAsUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second")
  );
  return new Date(utcMidnight - (representedAsUtc - utcMidnight));
}

export function buildHistoriqueWhere(filters: HistoriqueFilters): Prisma.RendezVousWhereInput {
  const AND: Prisma.RendezVousWhereInput[] = [];
  const query = filters.q.trim();
  if (query) {
    AND.push({
      OR: [
        { numeroTicket: { contains: query, mode: "insensitive" } },
        { camion: { is: { vin: { contains: query, mode: "insensitive" } } } },
        { camion: { is: { immatriculation: { contains: query, mode: "insensitive" } } } },
        { client: { is: { raisonSociale: { contains: query, mode: "insensitive" } } } },
        { client: { is: { chauffeurNom: { contains: query, mode: "insensitive" } } } },
        { client: { is: { gestionnaireNom: { contains: query, mode: "insensitive" } } } },
      ],
    });
  }

  const dateRange = dateBounds(filters);
  if (dateRange) AND.push({ dateDebut: dateRange });
  if (filters.statut !== "TOUS") AND.push({ statut: filters.statut });
  if (filters.priseEnCharge !== "TOUS") {
    AND.push({ client: { is: { typeContrat: filters.priseEnCharge } } });
  }
  if (filters.gamme !== "TOUS") {
    AND.push({ camion: { is: { modele: { contains: filters.gamme, mode: "insensitive" } } } });
  }
  if (filters.configuration !== "TOUS") {
    AND.push({ configurationArrivee: filters.configuration });
  }

  return AND.length ? { AND } : {};
}

export function buildHistoriqueUrl(filters: HistoriqueFilters, page: number): string {
  const params = buildFilterParams(filters);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/atelier/historique?${query}` : "/atelier/historique";
}

export function buildHistoriqueExportUrl(filters: HistoriqueFilters): string {
  const query = buildFilterParams(filters).toString();
  return query ? `/api/atelier/historique/export?${query}` : "/api/atelier/historique/export";
}

function buildFilterParams(filters: HistoriqueFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.dateDebut) params.set("dateDebut", filters.dateDebut);
  if (filters.dateFin) params.set("dateFin", filters.dateFin);
  if (filters.statut !== "TOUS") params.set("statut", filters.statut);
  if (filters.priseEnCharge !== "TOUS") params.set("priseEnCharge", filters.priseEnCharge);
  if (filters.gamme !== "TOUS") params.set("gamme", filters.gamme);
  if (filters.configuration !== "TOUS") params.set("configuration", filters.configuration);
  return params;
}

export function formatCsvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s\uFEFF]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function formatCsvDate(value: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", ...options }).format(value);
}
