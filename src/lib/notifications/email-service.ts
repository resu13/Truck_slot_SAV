import { prisma } from "@/lib/prisma";

export async function sendEmail(
  to: string,
  sujet: string,
  corps: string,
  rendezVousId: string
): Promise<void> {
  let statut = "ENVOYE";

  try {
    if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY !== "re_xxxx") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "TruckSlot SAV <onboarding@resend.dev>",
          to: [to],
          subject: sujet,
          text: corps,
        }),
      });
      if (!res.ok) {
        throw new Error(`Resend HTTP ${res.status}`);
      }
    } else {
      console.log("📧 [EMAIL SIMULÉ]", { to, sujet, corps });
    }
  } catch (error) {
    console.error("Erreur envoi email:", error);
    statut = "ECHEC";
  }

  await prisma.notificationLog.create({
    data: {
      rendezVousId,
      type: "EMAIL",
      destinataire: to,
      sujet,
      corps,
      statut,
    },
  });
}
