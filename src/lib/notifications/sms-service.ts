import { prisma } from "@/lib/prisma";
import { getNotificationsMode } from "./mode";
import { redactSecureRdvLinks } from "./redact-secure-links";

function maskPhoneNumber(phone: string): string {
  const suffix = phone.replace(/\D/g, "").slice(-2);
  return suffix ? `***${suffix}` : "***";
}

export async function sendSMS(
  to: string,
  message: string,
  rendezVousId: string,
  canal: "SMS" | "WHATSAPP" = "SMS"
): Promise<void> {
  let statut = "ENVOYE";

  try {
    if (getNotificationsMode() === "mock") {
      console.log(`📱 [${canal} SIMULÉ]`, {
        destinataire: maskPhoneNumber(to),
        contenu: "expurgé",
      });
    } else {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const token = process.env.TWILIO_AUTH_TOKEN;
      const from = process.env.TWILIO_PHONE_NUMBER;

      if (!sid || !token || !from || sid === "ACxxxx") {
        throw new Error("Les identifiants Twilio sont requis lorsque NOTIFICATIONS_MODE=live.");
      }
      const auth = Buffer.from(`${sid}:${token}`).toString("base64");
      const toFormatted = canal === "WHATSAPP" ? `whatsapp:${to}` : to;
      const fromFormatted = canal === "WHATSAPP" ? `whatsapp:${from}` : from;

      const body = new URLSearchParams({
        To: toFormatted,
        From: fromFormatted,
        Body: message,
      });

      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        }
      );

      if (!res.ok) {
        throw new Error(`Twilio HTTP ${res.status}`);
      }
    }
  } catch (error) {
    console.error(`Erreur envoi ${canal}:`, error);
    statut = "ECHEC";
  }

  await prisma.notificationLog.create({
    data: {
      rendezVousId,
      type: canal,
      destinataire: to,
      sujet: null,
      corps: redactSecureRdvLinks(message),
      statut,
    },
  });
}
