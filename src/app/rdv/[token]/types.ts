export interface RdvDetails {
  id: string;
  numeroTicket: string;
  typeIntervention: string;
  configurationArrivee: string;
  descriptionPanne: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  statut: string;
  tokenAnnulation: string;
  client: {
    raisonSociale: string;
    typeContrat: string;
  };
  camion: {
    immatriculation: string;
    marque: string;
    modele: string;
    vin: string | null;
  };
  travee: { nom: string } | null;
  mecanicien: { nom: string } | null;
}

export interface CreneauClient {
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  traveeId: string;
  traveeNom: string;
  mecanicienId: string;
  mecanicienNom: string;
}
