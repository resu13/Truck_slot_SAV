import { hasAtelierManagementAccess, type AtelierRole } from "@/lib/auth/atelier-role";
import { canAccessSavSection, canConfigureSavWorkshop, canCreateSavEmergency, canEditSavPointages, canEstimateSavPointages, canManageSavAppointments, canReceiveSavAppointments, canRegulateSavPointages } from "../services/permissions";
import type { SavSection } from "../types";

const panels = [
  { section: "rdv", href: "/sav/rdv", label: "Timeline Interactive" },
  { section: "rdv", href: "/sav/rdv#postes-travees", label: "Fosses & Sol" },
  { section: "pointage", href: "/sav/pointage", label: "Pointage en Zone" },
  { section: "directeur", href: "/sav/directeur#alertes", label: "Alertes & Dépassements" },
  { section: "directeur", href: "/sav/directeur", label: "Cockpit Directeur" },
  { section: "dg", href: "/sav/dg", label: "Pilotage DG" },
] satisfies { section: SavSection; href: string; label: string }[];

export function rolePanels(role: AtelierRole) {
  return panels.filter(({ section }) => canAccessSavSection(role, section));
}

export function roleActions(role: AtelierRole) {
  return {
    manageAppointments: canManageSavAppointments(role),
    receiveAppointments: canReceiveSavAppointments(role),
    createEmergency: canCreateSavEmergency(role),
    viewPointage: canAccessSavSection(role, "pointage"),
    editPointages: canEditSavPointages(role),
    estimate: canEstimateSavPointages(role),
    regulate: canRegulateSavPointages(role),
    configure: canConfigureSavWorkshop(role),
    managementViews: hasAtelierManagementAccess(role),
    readOnly: role === "DIRECTEUR_GENERAL",
  };
}
