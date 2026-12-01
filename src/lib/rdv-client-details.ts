import { prisma } from "@/lib/prisma";
import type { RdvDetails } from "@/app/rdv/[token]/types";

export async function getRdvClientDetails(token: string): Promise<RdvDetails | null> {
  const rdv = await prisma.rendezVous.findUnique({
    where: { tokenAnnulation: token },
    select: {
      id: true,
      numeroTicket: true,
      typeIntervention: true,
      configurationArrivee: true,
      descriptionPanne: true,
      dateDebut: true,
      dateFin: true,
      dureeMinutes: true,
      statut: true,
      tokenAnnulation: true,
      client: { select: { raisonSociale: true, typeContrat: true } },
      camion: {
        select: {
          immatriculation: true,
          marque: true,
          modele: true,
          vin: true,
        },
      },
      travee: { select: { nom: true } },
      mecanicien: { select: { nom: true } },
      enqueteSatisfaction: {
        select: {
          id: true,
          rendezVousId: true,
          noteGlobale: true,
          noteAccueil: true,
          noteDelai: true,
          noteQualiteIntervention: true,
          recommandeAtelier: true,
          commentaire: true,
          soumisLe: true,
        },
      },
    },
  });
  if (!rdv) return null;

  return {
    ...rdv,
    dateDebut: rdv.dateDebut.toISOString(),
    dateFin: rdv.dateFin.toISOString(),
    enqueteSatisfaction: rdv.enqueteSatisfaction
      ? { ...rdv.enqueteSatisfaction, soumisLe: rdv.enqueteSatisfaction.soumisLe.toISOString() }
      : null,
  };
}
