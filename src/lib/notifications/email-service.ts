import "server-only";

import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getNotificationsMode, type NotificationsMode } from "./mode";

const emailSchema = z.string().trim().email();
const DEFAULT_EMAIL_FROM = "SAV Atelier MAN <no-reply@atelier-man.local>";

export interface AtelierEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type EmailDeliveryResult =
  | { success: true; mode: NotificationsMode; id: string }
  | { success: false; error: string };

function failure(error: string): EmailDeliveryResult {
  console.error("[EMAIL] Envoi impossible:", error);
  return { success: false, error };
}

export async function envoyerEmailAtelier({
  to,
  subject,
  html,
  text,
}: AtelierEmail): Promise<EmailDeliveryResult> {
  let mode: NotificationsMode;
  try {
    mode = getNotificationsMode();
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Mode de notification invalide.");
  }

  const parsedTo = emailSchema.safeParse(to);
  if (!parsedTo.success) {
    return failure("L'adresse destinataire est vide ou invalide.");
  }

  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();

  if (mode !== "live") {
    const summary = text.replace(/\s+/g, " ").trim().slice(0, 320) || "(contenu vide)";
    console.log(
      [
        "[EMAIL MOCK]",
        `From (no-reply): ${from}`,
        `Reply-To: ${replyTo || "(non configuré)"}`,
        `To: ${parsedTo.data}`,
        `Subject: ${subject}`,
        `Résumé: ${summary}`,
      ].join("\n")
    );
    return { success: true, mode: "mock", id: `mock-email-${randomUUID()}` };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || /^re_x+$/i.test(apiKey)) {
    return failure("RESEND_API_KEY est obligatoire lorsque NOTIFICATIONS_MODE=live.");
  }

  const senderAddress = from.match(/<([^<>]+)>/)?.[1]?.trim() ?? from;
  if (senderAddress.toLowerCase().endsWith(".local")) {
    return failure("EMAIL_FROM doit utiliser un domaine vérifié et ne peut pas être .local en mode live.");
  }
  if (!emailSchema.safeParse(senderAddress).success) {
    return failure("EMAIL_FROM doit contenir une adresse e-mail valide.");
  }
  if (replyTo && !emailSchema.safeParse(replyTo).success) {
    return failure("EMAIL_REPLY_TO doit contenir une adresse e-mail valide.");
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: parsedTo.data,
      ...(replyTo ? { replyTo } : {}),
      subject,
      html,
      text,
    });

    if (error) {
      return failure(`Resend: ${error.message}`);
    }
    if (!data?.id) {
      return failure("Resend n'a pas retourné d'identifiant pour l'e-mail.");
    }

    return { success: true, mode: "live", id: data.id };
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Erreur inattendue du service Resend.");
  }
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  text: string,
  rendezVousId: string
): Promise<EmailDeliveryResult> {
  const result = await envoyerEmailAtelier({ to, subject, html, text });

  try {
    await prisma.notificationLog.create({
      data: {
        rendezVousId,
        type: "EMAIL",
        destinataire: to,
        sujet: subject,
        corps: text,
        statut: result.success
          ? result.mode === "mock"
            ? "SIMULE"
            : "ENVOYE"
          : "ECHEC",
      },
    });
  } catch (error) {
    console.error("Erreur d'enregistrement du journal e-mail:", error);
  }

  return result;
}
