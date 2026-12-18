import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import {
  enregistrerEnqueteSatisfaction,
  satisfactionAnswersSchema,
} from "@/lib/satisfaction";

const SatisfactionSchema = satisfactionAnswersSchema.extend({
  token: z.string().min(1).max(128),
  commentaire: z.string().trim().max(2000).nullable().optional().transform((value) => value ?? null),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await getAtelierApiUser(request);
    if (user) {
      return NextResponse.json({ error: "Cette enquête est réservée au client." }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
    }
    const parsed = SatisfactionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { token, ...answers } = parsed.data;
    const result = await enregistrerEnqueteSatisfaction(token, answers);
    if (result.status === "not_found") {
      return NextResponse.json({ error: "Rendez-vous introuvable." }, { status: 404 });
    }
    if (result.status === "not_eligible") {
      return NextResponse.json(
        { error: "L'enquête est disponible uniquement lorsque le véhicule est prêt pour retrait ou clôturé." },
        { status: 409 }
      );
    }
    if (result.status === "already_submitted") {
      return NextResponse.json(
        { error: "Une enquête a déjà été soumise pour ce rendez-vous." },
        { status: 409 }
      );
    }
    return NextResponse.json({ success: true, survey: result.survey }, { status: 201 });
  } catch (error) {
    console.error("Erreur POST /api/satisfaction:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'enregistrement." },
      { status: 500 }
    );
  }
}
