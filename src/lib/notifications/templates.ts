export interface TemplateParams {
  nomClient: string;
  immatriculation: string;
  numeroTicket: string;
  dateHeureFormatee: string;
  adresseAtelier: string;
  atelierNom: string;
  telephoneAtelier: string;
  emailReplyTo: string;
  lienSuivi: string;
  lienAnnulation?: string;
  lienSatisfaction?: string;
  traveeNom?: string;
  vin?: string | null;
  gammeMAN?: string;
  configurationArrivee?: string;
  priseEnCharge?: string;
  typeIntervention?: string;
}

interface EmailDetail {
  label: string;
  value: string;
}

interface EmailSpec {
  subject: string;
  title: string;
  introduction: string;
  details: EmailDetail[];
  paragraphs?: string[];
  action?: { label: string; url: string };
}

const noReplyNotice =
  "Cet e-mail est envoyé automatiquement depuis une adresse ne permettant pas la réception directe de réponses (no-reply). Pour toute modification, annulation ou question, utilisez votre espace de suivi en ligne ou contactez directement la réception atelier.";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createEmail(p: TemplateParams, spec: EmailSpec) {
  const detailsHtml = spec.details
    .map(
      ({ label, value }) =>
        `<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:14px;">${escapeHtml(label)}</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;">${escapeHtml(value)}</td></tr>`
    )
    .join("");
  const paragraphsHtml = (spec.paragraphs ?? [])
    .map((paragraph) => `<p style="margin:16px 0;color:#334155;line-height:1.6;">${escapeHtml(paragraph)}</p>`)
    .join("");
  const actionHtml = spec.action
    ? `<p style="margin:24px 0;text-align:center;"><a href="${escapeHtml(spec.action.url)}" style="display:inline-block;background:#E4002B;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:5px;">${escapeHtml(spec.action.label)}</a></p>`
    : "";
  const replyTo = p.emailReplyTo || "reception.sav@votre-domaine-man.ma";
  const detailsText = spec.details.map(({ label, value }) => `${label} : ${value}`).join("\n");
  const paragraphsText = (spec.paragraphs ?? []).join("\n\n");
  const actionText = spec.action ? `${spec.action.label} : ${spec.action.url}` : "";
  const text = [
    `Bonjour ${p.nomClient},`,
    spec.title,
    spec.introduction,
    detailsText,
    paragraphsText,
    actionText,
    `Suivre mon dossier : ${p.lienSuivi}`,
    noReplyNotice,
    `${p.atelierNom} — ${p.adresseAtelier}`,
    `Téléphone : ${p.telephoneAtelier}`,
    `Réception atelier : ${replyTo}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(spec.subject)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(spec.introduction)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:620px;border-collapse:collapse;background:#ffffff;border:1px solid #e2e8f0;">
          <tr>
            <td style="padding:20px 24px;background:#0F172A;border-bottom:4px solid #E4002B;color:#ffffff;font-size:14px;font-weight:700;">
              ${escapeHtml(p.atelierNom)}
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px;">
              <p style="margin:0 0 8px;color:#475569;font-size:15px;">Bonjour ${escapeHtml(p.nomClient)},</p>
              <h1 style="margin:0 0 14px;color:#0F172A;font-size:24px;line-height:1.3;">${escapeHtml(spec.title)}</h1>
              <p style="margin:0 0 18px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(spec.introduction)}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${detailsHtml}</table>
              ${paragraphsHtml}
              ${actionHtml}
              <p style="margin:24px 0 0;color:#334155;font-size:14px;line-height:1.6;">
                Pour consulter ou gérer votre dossier, <a href="${escapeHtml(p.lienSuivi)}" style="color:#B00025;font-weight:700;">accédez à votre espace de suivi</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#475569;font-size:12px;line-height:1.6;">
              <p style="margin:0 0 12px;">${escapeHtml(noReplyNotice)}</p>
              <p style="margin:0 0 12px;">
                <a href="${escapeHtml(p.lienSuivi)}" style="color:#B00025;font-weight:700;">Suivre ou gérer le dossier ${escapeHtml(p.numeroTicket)}</a>
              </p>
              <p style="margin:0;">
                <strong style="color:#0F172A;">${escapeHtml(p.atelierNom)}</strong><br>
                ${escapeHtml(p.adresseAtelier)}<br>
                Tél. : ${escapeHtml(p.telephoneAtelier)}<br>
                Réception atelier : <a href="mailto:${escapeHtml(replyTo)}" style="color:#B00025;">${escapeHtml(replyTo)}</a>
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject: spec.subject, html, text };
}

export const templates = {
  confirmationRDV: (p: TemplateParams) => ({
    sms: `Bonjour ${p.nomClient}, votre RDV pour le camion ${p.immatriculation} est confirmé le ${p.dateHeureFormatee} à l'atelier TruckSlot (${p.adresseAtelier}). Ticket : ${p.numeroTicket}. Annulation : ${p.lienAnnulation ?? ""}`,
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Confirmation du rendez-vous ${p.numeroTicket}`,
      title: "Votre rendez-vous est confirmé",
      introduction: "Votre rendez-vous atelier est enregistré. Retrouvez ci-dessous les informations de votre véhicule et de votre prise en charge.",
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Date et heure", value: p.dateHeureFormatee },
        { label: "Immatriculation", value: p.immatriculation },
        { label: "VIN", value: p.vin || "Non renseigné" },
        { label: "Gamme MAN", value: p.gammeMAN || "Non renseignée" },
        { label: "Configuration", value: p.configurationArrivee || "SOLO" },
        { label: "Prise en charge", value: p.priseEnCharge || "Non renseignée" },
        { label: "Intervention", value: p.typeIntervention || "Non renseignée" },
        { label: "Travée", value: p.traveeNom || "À attribuer" },
      ],
      paragraphs: ["Pour modifier ou annuler votre rendez-vous, utilisez votre espace de suivi sécurisé."],
      action: { label: "Gérer mon rendez-vous", url: p.lienSuivi },
    }),
  }),

  modificationRDV: (p: TemplateParams) => ({
    sms: `Votre rendez-vous ${p.numeroTicket} pour ${p.immatriculation} a été modifié. Nouveau créneau : ${p.dateHeureFormatee}. Suivi : ${p.lienSuivi}`,
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Nouveau créneau — ${p.numeroTicket}`,
      title: "Votre rendez-vous a été modifié",
      introduction: "Le nouveau créneau de votre rendez-vous est confirmé.",
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Nouveau créneau", value: p.dateHeureFormatee },
        { label: "Immatriculation", value: p.immatriculation },
        { label: "VIN", value: p.vin || "Non renseigné" },
        { label: "Gamme MAN", value: p.gammeMAN || "Non renseignée" },
        { label: "Configuration", value: p.configurationArrivee || "SOLO" },
        { label: "Prise en charge", value: p.priseEnCharge || "Non renseignée" },
      ],
      action: { label: "Consulter mon dossier", url: p.lienSuivi },
    }),
  }),

  annulationRDV: (p: TemplateParams) => ({
    sms: `Votre rendez-vous TruckSlot ${p.numeroTicket} pour le camion ${p.immatriculation}, prévu le ${p.dateHeureFormatee}, a été annulé. Pour toute question : ${p.adresseAtelier}.`,
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Annulation du rendez-vous ${p.numeroTicket}`,
      title: "Votre rendez-vous a été annulé",
      introduction: `Le rendez-vous prévu le ${p.dateHeureFormatee} pour le véhicule ${p.immatriculation} a été annulé.`,
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Immatriculation", value: p.immatriculation },
        { label: "Statut", value: "Annulé" },
      ],
      paragraphs: ["Vous pouvez consulter votre dossier ou contacter la réception atelier pour toute question."],
      action: { label: "Consulter mon dossier", url: p.lienSuivi },
    }),
  }),

  rappelJMoinsUn: (p: TemplateParams) => ({
    sms: `Rappel TruckSlot : votre camion ${p.immatriculation} est attendu demain (${p.dateHeureFormatee}). Adresse : ${p.adresseAtelier}. Réf : ${p.numeroTicket}.`,
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Rappel de votre rendez-vous demain — ${p.numeroTicket}`,
      title: "Rappel : votre rendez-vous est prévu demain",
      introduction: `Nous vous attendons demain, ${p.dateHeureFormatee}, à l'atelier.`,
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Véhicule", value: p.immatriculation },
        { label: "Adresse de l'atelier", value: p.adresseAtelier },
      ],
      paragraphs: ["Consigne d'arrivée : présentez-vous à l'accueil de l'atelier avec les documents du véhicule et votre référence de ticket."],
      action: { label: "Voir mon rendez-vous", url: p.lienSuivi },
    }),
  }),

  camionPret: (p: TemplateParams) => ({
    sms: `Votre camion ${p.immatriculation} est prêt à l'atelier TruckSlot (${p.adresseAtelier}). Vous pouvez venir le récupérer. Ticket : ${p.numeroTicket}.`,
    whatsapp: `TruckSlot SAV : Votre camion ${p.immatriculation} est prêt à l'atelier (${p.adresseAtelier}). Ticket : ${p.numeroTicket}.`,
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Votre véhicule est prêt — ${p.numeroTicket}`,
      title: "Votre véhicule est prêt pour le retrait",
      introduction: `Les travaux sur votre véhicule ${p.immatriculation} sont terminés. Vous pouvez le récupérer à l'atelier.`,
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Immatriculation", value: p.immatriculation },
        { label: "Adresse de retrait", value: p.adresseAtelier },
      ],
      paragraphs: ["Après le retrait, vous pouvez partager votre expérience en répondant à notre enquête de satisfaction."],
      action: {
        label: "Répondre à l'enquête de satisfaction",
        url: p.lienSatisfaction || p.lienSuivi,
      },
    }),
  }),

  cloture: (p: TemplateParams) => ({
    email: createEmail(p, {
      subject: `[SAV Atelier MAN] Intervention clôturée ${p.numeroTicket}`,
      title: "Votre dossier d'intervention est clôturé",
      introduction: `L'intervention sur le véhicule ${p.immatriculation} est terminée.`,
      details: [
        { label: "Ticket", value: p.numeroTicket },
        { label: "Immatriculation", value: p.immatriculation },
        { label: "Date de clôture", value: p.dateHeureFormatee },
      ],
      paragraphs: ["Votre avis nous aide à améliorer la qualité de notre service atelier."],
      action: {
        label: "Répondre à l'enquête de satisfaction",
        url: p.lienSatisfaction || p.lienSuivi,
      },
    }),
  }),
};
