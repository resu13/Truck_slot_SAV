export type StepVehiculeData = {
  found: boolean;
  clientId?: string;
  camionId?: string;
  immatriculation: string;
  marque: string;
  modele: string;
  kilometrage: number;
  longueurType: "SOLO" | "ATTELE";
  raisonSociale: string;
  typeContrat: "GARANTIE" | "CONTRAT_ENTRETIEN" | "HORS_GARANTIE";
  gestionnaireNom: string;
  gestionnaireEmail: string;
  gestionnaireTel: string;
  chauffeurNom: string;
  chauffeurTel: string;
};

export type StepBesoinData = {
  typeIntervention: "DIAGNOSTIC" | "REVISION" | "PANNE_MECANIQUE" | "URGENCE";
  kilometrage: number;
  configurationArrivee: "SOLO" | "ATTELE";
  descriptionPanne: string;
  photoUrl: string | null;
};

export type CreneauSelectionne = {
  dateDebut: string;
  dateFin: string;
  traveeId: string;
  traveeNom: string;
  mecanicienId: string;
  mecanicienNom: string;
  dureeMinutes: number;
};

export type RdvConfirme = {
  id: string;
  numeroTicket: string;
  tokenAnnulation: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  typeIntervention: string;
  configurationArrivee: string;
  camion: { immatriculation: string; marque: string; modele: string };
  travee: { nom: string } | null;
  mecanicien: { nom: string } | null;
};
