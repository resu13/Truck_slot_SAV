export const ATELIER_ROLES = [
  "DIRECTEUR_SAV",
  "CHEF_ATELIER",
  "RECEPTIONNAIRE",
  "DIRECTEUR_GENERAL",
] as const;

export type AtelierRole = (typeof ATELIER_ROLES)[number];

export const ATELIER_ROLE_LABELS: Record<AtelierRole, string> = {
  DIRECTEUR_SAV: "Directeur SAV",
  CHEF_ATELIER: "Chef d'atelier",
  RECEPTIONNAIRE: "Réceptionnaire",
  DIRECTEUR_GENERAL: "Directeur général",
};

export function isAtelierRole(value: unknown): value is AtelierRole {
  return typeof value === "string" && ATELIER_ROLES.some((role) => role === value);
}

export function hasAtelierManagementAccess(role: AtelierRole): boolean {
  return role === "DIRECTEUR_SAV" || role === "CHEF_ATELIER" || role === "DIRECTEUR_GENERAL";
}

export function canUseWorkshopTimeclock(role: AtelierRole): boolean {
  return hasAtelierManagementAccess(role);
}

export function canViewWorkshopAnalytics(role: AtelierRole): boolean {
  return role === "DIRECTEUR_GENERAL" || role === "DIRECTEUR_SAV" || role === "CHEF_ATELIER";
}
