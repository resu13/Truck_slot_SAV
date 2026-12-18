export interface AtelierTravee {
  id: string;
  nom: string;
  type?: "POSTE" | "FOSSE";
  accepteAttele: boolean;
  estActive: boolean;
}

export interface AtelierZone {
  id: string;
  nom: string;
  type: "POSTE" | "FOSSE";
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
  numeroOR: string | null;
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

export interface AtelierReport {
  id: string;
  rendezVousId: string | null;
  pointageId: string | null;
  camionId: string;
  dateDebut: string;
  dateFin: string;
  statut: "RESERVE" | "A_PLANIFIER";
  motif: string;
  traveeId: string | null;
  rendezVous: AtelierRdv | null;
  camion: {
    id: string; immatriculation: string; marque: string; modele: string;
    longueurType: "SOLO" | "ATTELE";
    client: { raisonSociale: string; typeContrat: AtelierRdv["client"]["typeContrat"] };
  };
  zone: { id: string; nom: string; type: "TRAVEE" | "POSTE" | "FOSSE" } | null;
  mecanicien: { id: string; nom: string } | null;
  pointage: { typeIntervention: string } | null;
}

export interface AtelierPointageActif {
  id: string;
  rendezVousId: string | null;
  camionId: string;
  entreeAt: string;
  estimationCouranteMin: number;
  typeIntervention: string;
  zone: { id: string; nom: string; type: "TRAVEE" | "POSTE" | "FOSSE"; traveeId: string | null };
  camion: { immatriculation: string; longueurType: "SOLO" | "ATTELE"; client: { typeContrat: AtelierRdv["client"]["typeContrat"] } };
  rendezVous: { numeroTicket: string; configurationArrivee: string; statut: string; typeIntervention: string } | null;
}
