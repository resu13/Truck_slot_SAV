import { prisma } from "@/lib/prisma";
import {
  ATELIER_ADRESSE,
  ATELIER_NOM,
  ATELIER_TELEPHONE,
  TYPES_INTERVENTION_LABELS,
} from "@/lib/constants";
import { templates, type TemplateParams } from "./templates";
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
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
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

type LoadedRdv = NonNullable<Awaited<ReturnType<typeof loadRdv>>>;

function buildTemplateParams(rdv: LoadedRdv): TemplateParams {
  const secureToken = encodeURIComponent(rdv.tokenAnnulation);
  const baseUrl = getBaseUrl();
  const priseEnChargeLabels: Record<string, string> = {
    GARANTIE_CONSTRUCTEUR: "Garantie constructeur",
    CONTRAT_SERVICECARE: "Contrat ServiceCare",
    HORS_GARANTIE: "Hors garantie",
  };

  return {
    nomClient: rdv.client.gestionnaireNom || rdv.client.raisonSociale,
    immatriculation: rdv.camion.immatriculation,
    numeroTicket: rdv.numeroTicket,
    dateHeureFormatee: formatDateFr(rdv.dateDebut),
    adresseAtelier: ATELIER_ADRESSE,
    atelierNom: ATELIER_NOM,
    telephoneAtelier: ATELIER_TELEPHONE,
    emailReplyTo: process.env.EMAIL_REPLY_TO?.trim() || "reception.sav@votre-domaine-man.ma",
    lienSuivi: `${baseUrl}/rdv/${secureToken}`,
    lienAnnulation: `${baseUrl}/rdv/${secureToken}`,
    lienSatisfaction: `${baseUrl}/rdv/${secureToken}#enquete`,
    traveeNom: rdv.travee?.nom,
    vin: rdv.camion.vin,
    gammeMAN: `${rdv.camion.marque} ${rdv.camion.modele}`.trim(),
    configurationArrivee: rdv.configurationArrivee,
    priseEnCharge: priseEnChargeLabels[rdv.client.typeContrat] ?? rdv.client.typeContrat,
    typeIntervention: TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention,
  };
}

export async function notifierConfirmationRDV(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.confirmationRDV(buildTemplateParams(rdv));
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
      rdv.id
    );

    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id, "SMS");
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id, "SMS");
    }
  } catch (error) {
    console.error("notifierConfirmationRDV error:", error);
  }
}

export async function notifierModificationRDV(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.modificationRDV(buildTemplateParams(rdv));
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
      rdv.id
    );

    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id, "SMS");
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id, "SMS");
    }
  } catch (error) {
    console.error("notifierModificationRDV error:", error);
  }
}

export async function notifierAnnulationRDV(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.annulationRDV(buildTemplateParams(rdv));
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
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

    const msg = templates.rappelJMoinsUn(buildTemplateParams(rdv));
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
      rdv.id
    );

    const tel = rdv.client.chauffeurTel || rdv.client.gestionnaireTel;
    if (tel) {
      await sendSMS(tel, msg.sms, rdv.id, "SMS");
    }
  } catch (error) {
    console.error("notifierRappelJMoinsUn error:", error);
  }
}

export async function notifierCamionPret(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.camionPret(buildTemplateParams(rdv));
    if (rdv.client.chauffeurTel) {
      await sendSMS(rdv.client.chauffeurTel, msg.sms, rdv.id, "SMS");
      await sendSMS(rdv.client.chauffeurTel, msg.whatsapp, rdv.id, "WHATSAPP");
    }
    if (rdv.client.gestionnaireTel) {
      await sendSMS(rdv.client.gestionnaireTel, msg.sms, rdv.id, "SMS");
    }
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
      rdv.id
    );
  } catch (error) {
    console.error("notifierCamionPret error:", error);
  }
}

export async function notifierCloture(rdvId: string): Promise<void> {
  try {
    const rdv = await loadRdv(rdvId);
    if (!rdv) return;

    const msg = templates.cloture({
      ...buildTemplateParams(rdv),
      dateHeureFormatee: formatDateFr(new Date()),
    });
    await sendEmail(
      rdv.client.gestionnaireEmail,
      msg.email.subject,
      msg.email.html,
      msg.email.text,
      rdv.id
    );
  } catch (error) {
    console.error("notifierCloture error:", error);
  }
}
