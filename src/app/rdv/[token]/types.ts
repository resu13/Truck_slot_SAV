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
  enqueteSatisfaction: SatisfactionDetails | null;
}

export interface SatisfactionDetails {
  id: string;
  rendezVousId: string;
  noteGlobale: number;
  noteAccueil: number;
  noteDelai: number;
  noteQualiteIntervention: number;
  recommandeAtelier: boolean;
  commentaire: string | null;
  soumisLe: string;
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
