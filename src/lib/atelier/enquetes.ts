import { Prisma } from "@prisma/client";
import { z } from "zod";

const periodValues = ["30j", "trimestre", "annee", "tout"] as const;
const filterValues = ["TOUTES", "ALERTES", "POSITIVES", "COMMENTAIRES"] as const;

export type EnqueteFilters = {
  period: (typeof periodValues)[number];
  filter: (typeof filterValues)[number];
  page: number;
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

const schema = z.object({
  period: z.enum(periodValues).default("30j"),
  filter: z.enum(filterValues).default("TOUTES"),
  page: z.number().int().min(1).max(100_000).default(1),
});

function firstValue(value: string | string[] | null | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

export function parseEnqueteFilters(
  params: URLSearchParams | SearchParamsRecord
): { success: true; data: EnqueteFilters } | { success: false; message: string } {
  const get = (key: string) => params instanceof URLSearchParams
    ? params.get(key) ?? undefined
    : firstValue(params[key]);
  const page = get("page");
  const parsed = schema.safeParse({
    period: get("period"),
    filter: get("filter"),
    page: page ? Number(page) : 1,
  });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Filtres invalides." };
  }
  return { success: true, data: parsed.data };
}

export function getEnqueteStartDate(period: EnqueteFilters["period"], now = new Date()): Date | undefined {
  if (period === "tout") return undefined;
  if (period === "30j") return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const start = new Date(now.getFullYear(), period === "annee" ? 0 : Math.floor(now.getMonth() / 3) * 3, 1);
  if (period === "annee") return start;
  return start;
}

export function buildEnquetePeriodWhere(
  period: EnqueteFilters["period"],
  now = new Date()
): Prisma.EnqueteSatisfactionWhereInput {
  const start = getEnqueteStartDate(period, now);
  return start ? { soumisLe: { gte: start } } : {};
}

export function buildEnquetesWhere(
  filters: EnqueteFilters,
  now = new Date()
): Prisma.EnqueteSatisfactionWhereInput {
  const AND: Prisma.EnqueteSatisfactionWhereInput[] = [buildEnquetePeriodWhere(filters.period, now)];
  if (filters.filter === "ALERTES") AND.push({ noteGlobale: { lte: 2 } });
  if (filters.filter === "POSITIVES") AND.push({ noteGlobale: { gte: 4 } });
  if (filters.filter === "COMMENTAIRES") AND.push({ commentaire: { not: null } });
  return { AND };
}

export function buildEnqueteExportUrl(filters: EnqueteFilters): string {
  const params = new URLSearchParams();
  if (filters.period !== "30j") params.set("period", filters.period);
  if (filters.filter !== "TOUTES") params.set("filter", filters.filter);
  const query = params.toString();
  return query ? `/api/atelier/enquetes/export?${query}` : "/api/atelier/enquetes/export";
}

export function buildEnquetePageUrl(filters: EnqueteFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.period !== "30j") params.set("period", filters.period);
  if (filters.filter !== "TOUTES") params.set("filter", filters.filter);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/atelier/enquetes?${query}` : "/atelier/enquetes";
}

export function percentage(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}
