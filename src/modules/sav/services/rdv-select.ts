import { Prisma } from "@prisma/client";

export const rdvSelect = {
  id: true, numeroTicket: true, numeroBonCommande: true, typeIntervention: true,
  descriptionPanne: true, configurationArrivee: true, dateDebut: true, dateFin: true,
  dureeMinutes: true, statut: true, tokenAnnulation: true, kilometrageAuRdv: true,
  traveeId: true, mecanicienId: true,
  client: { select: {
    id: true, raisonSociale: true, ice: true, gestionnaireNom: true, gestionnaireEmail: true,
    gestionnaireTel: true, chauffeurNom: true, chauffeurTel: true, typeContrat: true,
  } },
  camion: { select: { id: true, immatriculation: true, marque: true, modele: true, vin: true, kilometrage: true } },
  travee: { select: { id: true, nom: true, accepteAttele: true, estActive: true } },
  mecanicien: { select: { id: true, nom: true, specialite: true, estActif: true, estDisponible: true } },
} satisfies Prisma.RendezVousSelect;
