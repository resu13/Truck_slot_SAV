import type { AtelierRole } from "@/lib/auth/atelier-role";
import type { SavSection } from "../types";

const permissions: Record<SavSection, readonly AtelierRole[]> = {
  rdv: ["RECEPTIONNAIRE", "CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL"],
  pointage: ["CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL"],
  directeur: ["CHEF_ATELIER", "DIRECTEUR_SAV", "DIRECTEUR_GENERAL"],
  dg: ["DIRECTEUR_SAV", "DIRECTEUR_GENERAL"],
};

export function canAccessSavSection(role: AtelierRole, section: SavSection): boolean {
  return permissions[section].includes(role);
}

export function canManageSavAppointments(role: AtelierRole): boolean {
  return role === "RECEPTIONNAIRE" || role === "CHEF_ATELIER" || role === "DIRECTEUR_SAV";
}

export function canManageNumeroOR(role: AtelierRole): boolean {
  return canManageSavAppointments(role);
}

export function canReceiveSavAppointments(role: AtelierRole): boolean {
  return canManageSavAppointments(role);
}

export function canCreateSavEmergency(role: AtelierRole): boolean {
  return canReceiveSavAppointments(role);
}

export function canEditSavPointages(role: AtelierRole): boolean {
  return role === "CHEF_ATELIER" || role === "DIRECTEUR_SAV";
}

export function canEstimateSavPointages(role: AtelierRole): boolean {
  return role === "CHEF_ATELIER";
}

export function canRegulateSavPointages(role: AtelierRole): boolean {
  return role === "CHEF_ATELIER" || role === "DIRECTEUR_SAV";
}

export function canConfigureSavWorkshop(role: AtelierRole): boolean {
  return role === "CHEF_ATELIER" || role === "DIRECTEUR_SAV";
}
