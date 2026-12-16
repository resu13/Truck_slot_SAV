import type { AtelierRole } from "@/lib/auth/atelier-role";
export type { AtelierMecanicien, AtelierRdv, AtelierTravee, AtelierReport, AtelierPointageActif } from "./workshop";

export type SavSection = "rdv" | "pointage" | "directeur" | "dg";

export type SavViewer = {
  id: string;
  nom: string;
  role: AtelierRole;
};

export type SavPeriod = "semaine" | "mois" | "trimestre";
