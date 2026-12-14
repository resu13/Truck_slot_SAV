export const ATELIER_HORAIRES = {
  semaine: { debut: 8, fin: 18 },
  samedi: { debut: 8, fin: 13 },
};
export const DUREES_INTERVENTION = {
  DIAGNOSTIC: 60,
  REVISION: 180,
  PANNE_MECANIQUE: 240,
  URGENCE: 120,
} as const;
export const DELAI_MIN_RESERVATION_HEURES = 2;
export const STATUTS_COULEURS: Record<string, string> = {
  CONFIRME: "bg-blue-100 text-blue-800 border-blue-200",
  ARRIVE: "bg-yellow-100 text-yellow-800 border-yellow-200",
  EN_COURS: "bg-orange-100 text-orange-800 border-orange-200",
  EN_COURS_ATELIER: "bg-orange-100 text-orange-800 border-orange-200",
  TERMINE_ATELIER: "bg-orange-100 text-orange-800 border-orange-200",
  PRET_RETRAIT: "bg-green-100 text-green-800 border-green-200",
  CLOTURE: "bg-gray-100 text-gray-600 border-gray-200",
  ANNULE: "bg-red-100 text-red-700 border-red-200",
};
export const STATUTS_LABELS: Record<string, string> = {
  CONFIRME: "Confirmé",
  ARRIVE: "Arrivé",
  EN_COURS: "En cours",
  EN_COURS_ATELIER: "En cours en atelier",
  TERMINE_ATELIER: "Travaux atelier terminés",
  PRET_RETRAIT: "Prêt au retrait",
  CLOTURE: "Clôturé",
  ANNULE: "Annulé",
};
export const TYPES_INTERVENTION_LABELS: Record<string, string> = {
  DIAGNOSTIC: "Diagnostic",
  REVISION: "Révision",
  PANNE_MECANIQUE: "Panne mécanique",
  URGENCE: "Urgence",
};
export const ATELIER_ADRESSE = process.env.ATELIER_ADRESSE ?? "Zone Industrielle, Casablanca";
export const ATELIER_NOM = process.env.ATELIER_NOM ?? "MAN Truck & Bus — Atelier SAV";
export const ATELIER_TELEPHONE = process.env.ATELIER_TELEPHONE ?? "+212 5 22 00 00 00";
