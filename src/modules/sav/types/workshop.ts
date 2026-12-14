export interface AtelierTravee {
  id: string;
  nom: string;
  accepteAttele: boolean;
  estActive: boolean;
}

export interface AtelierMecanicien {
  id: string;
  nom: string;
  specialite:
    | "POLYVALENT"
    | "MECANIQUE_LOURDE"
    | "DIAGNOSTIC_MAN_CATS"
    | "HYDRAULIQUE_CARROSSERIE";
  estActif: boolean;
  estDisponible: boolean;
  indisponibilites?: Array<{ dateDebut: string; dateFin: string }>;
}

export interface AtelierRdv {
  id: string;
  numeroTicket: string;
  numeroBonCommande: string | null;
  typeIntervention: string;
  descriptionPanne: string;
  photoUrl?: string | null;
  configurationArrivee: string;
  dateDebut: string;
  dateFin: string;
  dureeMinutes: number;
  kilometrageAuRdv: number | null;
  statut: string;
  tokenAnnulation?: string;
  traveeId: string | null;
  mecanicienId: string | null;
  client: {
    id: string;
    raisonSociale: string;
    ice: string | null;
    gestionnaireNom: string;
    gestionnaireEmail: string;
    gestionnaireTel: string;
    chauffeurNom: string | null;
    chauffeurTel: string | null;
    typeContrat: "GARANTIE_CONSTRUCTEUR" | "CONTRAT_SERVICECARE" | "HORS_GARANTIE";
  };
  camion: {
    id: string;
    immatriculation: string;
    marque: string;
    modele: string;
    vin: string | null;
    kilometrage: number;
  };
  travee: AtelierTravee | null;
  mecanicien: AtelierMecanicien | null;
}
