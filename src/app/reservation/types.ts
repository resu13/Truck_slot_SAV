export type StepVehiculeData = {
  found: boolean;
  clientId?: string;
  camionId?: string;
  immatriculation: string;
  vin: string;
  marque: string;
  modele: string;
  kilometrage: number;
  longueurType: "SOLO" | "ATTELE";
  raisonSociale: string;
  ice: string;
  typeContrat: "GARANTIE_CONSTRUCTEUR" | "CONTRAT_SERVICECARE" | "HORS_GARANTIE";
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
  traveeType: "FOSSE" | "SOL";
  mecanicienId: string;
  mecanicienNom: string;
  dureeMinutes: number;
};

export type RdvConfirme = {
  numeroTicket: string;
  tokenAnnulation: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  typeIntervention: string;
  configurationArrivee: string;
  descriptionPanne: string;
  client: {
    raisonSociale: string;
    chauffeurNom: string | null;
    chauffeurTel: string | null;
  } | null;
  camion: {
    immatriculation: string;
    marque: string;
    modele: string;
    kilometrage: number;
  };
  travee: { nom: string } | null;
  mecanicien: { nom: string } | null;
};
