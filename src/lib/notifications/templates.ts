export interface TemplateParams {
  nomClient: string;
  immatriculation: string;
  numeroTicket: string;
  dateHeureFormatee: string;
  adresseAtelier: string;
  lienAnnulation?: string;
  lienSatisfaction?: string;
  traveeNom?: string;
}

export const templates = {
  confirmationRDV: (p: TemplateParams) => ({
    sms: `Bonjour ${p.nomClient}, votre RDV pour le camion ${p.immatriculation} est confirmé le ${p.dateHeureFormatee} à l'atelier TruckSlot (${p.adresseAtelier}). Ticket : ${p.numeroTicket}. Annulation : ${p.lienAnnulation ?? ""}`,
    email: {
      sujet: `[TruckSlot SAV] Confirmation RDV ${p.numeroTicket} — ${p.immatriculation}`,
      corps: `Bonjour ${p.nomClient},\n\nVotre rendez-vous est confirmé.\n\n- Ticket : ${p.numeroTicket}\n- Véhicule : ${p.immatriculation}\n- Date et heure : ${p.dateHeureFormatee}\n- Travée : ${p.traveeNom ?? "À attribuer"}\n- Adresse : ${p.adresseAtelier}\n\nPour modifier ou annuler votre rendez-vous avant son début (report soumis au délai minimum de 2 heures) :\n${p.lienAnnulation ?? ""}\n\nCordialement,\nL'équipe TruckSlot SAV`,
    },
  }),

  annulationRDV: (p: TemplateParams) => ({
    sms: `Votre rendez-vous TruckSlot ${p.numeroTicket} pour le camion ${p.immatriculation}, prévu le ${p.dateHeureFormatee}, a été annulé. Pour toute question : ${p.adresseAtelier}.`,
    email: {
      sujet: `[TruckSlot SAV] Annulation du rendez-vous ${p.numeroTicket}`,
      corps: `Bonjour ${p.nomClient},\n\nVotre rendez-vous pour le camion ${p.immatriculation}, prévu le ${p.dateHeureFormatee}, a été annulé.\n\nRéférence ticket : ${p.numeroTicket}\nAtelier : ${p.adresseAtelier}\n\nCordialement,\nL'équipe TruckSlot SAV`,
    },
  }),

  rappelJMoinsUn: (p: TemplateParams) => ({
    sms: `Rappel TruckSlot : votre camion ${p.immatriculation} est attendu demain (${p.dateHeureFormatee}). Adresse : ${p.adresseAtelier}. Réf : ${p.numeroTicket}.`,
    email: {
      sujet: `[TruckSlot SAV] Rappel RDV demain — ${p.immatriculation} (${p.numeroTicket})`,
      corps: `Bonjour ${p.nomClient},\n\nNous vous rappelons que votre camion ${p.immatriculation} est attendu demain ${p.dateHeureFormatee} à l'atelier TruckSlot SAV.\n\nAdresse : ${p.adresseAtelier}\nTicket : ${p.numeroTicket}\n\nÀ demain,\nL'équipe TruckSlot SAV`,
    },
  }),

  camionPret: (p: TemplateParams) => ({
    sms: `Votre camion ${p.immatriculation} est prêt à l'atelier TruckSlot (${p.adresseAtelier}). Vous pouvez venir le récupérer. Ticket : ${p.numeroTicket}.`,
    whatsapp: `✅ *TruckSlot SAV* : Votre camion *${p.immatriculation}* est prêt à l'atelier (${p.adresseAtelier}). Ticket : ${p.numeroTicket}.`,
    email: {
      sujet: `[TruckSlot SAV] Votre camion ${p.immatriculation} est prêt — ${p.numeroTicket}`,
      corps: `Bonjour ${p.nomClient},\n\nBonne nouvelle : les travaux sur votre camion ${p.immatriculation} sont terminés.\nVotre véhicule est prêt pour le retrait à l'atelier (${p.adresseAtelier}).\n\nRéférence ticket : ${p.numeroTicket}\n\nCordialement,\nL'équipe TruckSlot SAV`,
    },
  }),

  cloture: (p: TemplateParams) => ({
    email: {
      sujet: `[TruckSlot SAV] Intervention clôturée ${p.numeroTicket} — Votre avis compte`,
      corps: `Bonjour ${p.nomClient},\n\nVotre dossier d'intervention ${p.numeroTicket} concernant le véhicule ${p.immatriculation} est désormais clôturé.\n\nVotre avis nous aide à améliorer notre service atelier. Donnez-nous une note en 10 secondes :\n${p.lienSatisfaction ?? ""}\n\nMerci pour votre confiance,\nL'équipe TruckSlot SAV`,
    },
  }),
};
