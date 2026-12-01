import { prisma } from "@/lib/prisma";
import { ATELIER_ADRESSE } from "@/lib/constants";
import { templates } from "./templates";
import { sendEmail } from "./email-service";
import { sendSMS } from "./sms-service";

function formatDateFr(date: Date): string {
  return date.toLocaleString("fr-FR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

async function loadRdv(rdvId: string) {
  return prisma.rendezVous.findUnique({
    where: { id: rdvId },
    include: {
      client: true,
      camion: true,
      travee: true,
      mecanicien: true,
    },
  });
}

export async function notifierConfirmationRDV(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const baseUrl = getBaseUrl();
    const msg = templates.confirmationRDV({
      nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
      immatriculation: rdv.camion.immatriculation,
      numeroTicket: rdv.numeroTicket,
      dateHeureFormatee: formatDateFr(rdv.dateDebut),
      adresseAtelier: ATELIER_ADRESSE,
      lienAnnulation: `${baseUrl}/rdv/${rdv.tokenAnnulation}`,
      traveeNom: rdv.travee?.nom,
    });

    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.sujet,
      msg.email.corps,
      rdv.id
    );

    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id, "SMS");
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id, "SMS");
    }
  } catch (err) {
    console.error("notifierConfirmationRDV error:", err);
  }
}

export async function notifierAnnulationRDV(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.annulationRDV({
      nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
      immatriculation: rdv.camion.immatriculation,
      numeroTicket: rdv.numeroTicket,
      dateHeureFormatee: formatDateFr(rdv.dateDebut),
      adresseAtelier: ATELIER_ADRESSE,
    });

    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.sujet,
      msg.email.corps,
      rdv.id
    );
    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id);
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id);
    }
  } catch (error) {
    console.error("notifierAnnulationRDV error:", error);
  }
}

export async function notifierRappelJMoinsUn(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.rappelJMoinsUn({
      nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
      immatriculation: rdv.camion.immatriculation,
      numeroTicket: rdv.numeroTicket,
      dateHeureFormatee: formatDateFr(rdv.dateDebut),
      adresseAtelier: ATELIER_ADRESSE,
    });

    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.sujet,
      msg.email.corps,
      rdv.id
    );

    const tel = rdv.client.chauffeurTel || rdv.client.gestionnaireTel;
    if (tel) {
      await sendSMS(tel, msg.sms, rdv.id, "SMS");
    }
  } catch (err) {
    console.error("notifierRappelJMoinsUn error:", err);
  }
}

export async function notifierCamionPret(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.camionPret({
      nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
      immatriculation: rdv.camion.immatriculation,
      numeroTicket: rdv.numeroTicket,
      dateHeureFormatee: formatDateFr(rdv.dateDebut),
      adresseAtelier: ATELIER_ADRESSE,
    });

    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id, "SMS");
      await sendSMS(rdv.client.chauffeurTel, msg.whatsapp, rdv.id, "WHATSAPP");
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id, "SMS");
    }
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.sujet,
      msg.email.corps,
      rdv.id
    );
  } catch (err) {
    console.error("notifierCamionPret error:", err);
  }
}

export async function notifierCloture(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const baseUrl = getBaseUrl();
    const msg = templates.cloture({
      nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
      immatriculation: rdv.camion.immatriculation,
      numeroTicket: rdv.numeroTicket,
      dateHeureFormatee: formatDateFr(new Date()),
      adresseAtelier: ATELIER_ADRESSE,
      lienSatisfaction: `${baseUrl}/satisfaction/${rdv.tokenAnnulation}`,
    });

    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.sujet,
      msg.email.corps,
      rdv.id
    );
  } catch (err) {
    console.error("notifierCloture error:", err);
  }
}
