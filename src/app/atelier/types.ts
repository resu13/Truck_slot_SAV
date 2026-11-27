export interface AtelierTravee {
  id: string;
  nom: string;
  accepteAttele: boolean;
}

export interface AtelierMecanicien {
  id: string;
  nom: string;
  specialite: string;
}

export interface AtelierRdv {
  id: string;
  numeroTicket: string;
  typeIntervention: string;
  descriptionPanne: string;
  photoUrl: string | null;
  configurationArrivee: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  statut: string;
  tokenAnnulation: string;
  traveeId: string | null;
  mecanicienId: string | null;
  client: {
    id: string;
    raisonSociale: string;
    gestionnaireNom: string;
    gestionnaireTel: string;
    chauffeurNom: string | null;
    chauffeurTel: string | null;
  };
  camion: {
    id: string;
    immatriculation: string;
    marque: string;
    modele: string;
    kilometrage: number;
  };
  travee: AtelierTravee | null;
  mecanicien: AtelierMecanicien | null;
}
