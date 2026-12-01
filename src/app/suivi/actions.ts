"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const accessSchema = z.object({
  numeroTicket: z.string().trim().transform((value) => value.toUpperCase()).pipe(
    z.string().regex(/^MAN-\d{4}-\d{4}$/, "Format attendu : MAN-AAAA-XXXX.")
  ),
  jeton: z.string().trim().min(20).max(64),
});

export async function ouvrirSuiviTicket(data: FormData): Promise<{ error: string } | never> {
  const parsed = accessSchema.safeParse({
    numeroTicket: data.get("numeroTicket"),
    jeton: data.get("jeton"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies." };
  }

  let rdv: { tokenAnnulation: string } | null;
  try {
    rdv = await prisma.rendezVous.findFirst({
      where: {
        numeroTicket: parsed.data.numeroTicket,
        tokenAnnulation: parsed.data.jeton,
      },
      select: { tokenAnnulation: true },
    });
  } catch (error) {
    console.error("Erreur de recherche du ticket de suivi:", error);
    return { error: "Le suivi est temporairement indisponible. Réessayez." };
  }
  if (!rdv) {
    return { error: "Ticket ou jeton sécurisé invalide. Vérifiez le lien reçu lors de la réservation." };
  }

  redirect(`/rdv/${rdv.tokenAnnulation}`);
}
