import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  annulerRendezVous,
  replanifierRendezVous,
} from "@/lib/scheduling-engine";
import {
  notifierAnnulationRDV,
  notifierModificationRDV,
} from "@/lib/notifications/notification-service";
import { getRdvClientDetails } from "@/lib/rdv-client-details";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const rdv = await getRdvClientDetails(token);

  if (!rdv) {
    return NextResponse.json({ error: "Rendez-vous introuvable" }, { status: 404 });
  }

  return NextResponse.json({ rdv });
}

export async function PATCH(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const rawBody = await _request.text();
    if (rawBody.trim()) {
      let body: unknown;
      try {
        body = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: "Données de modification invalides." }, { status: 400 });
      }

      const schema = z.object({
        dateDebut: z.string().datetime(),
        dateFin: z.string().datetime(),
        traveeId: z.string().min(1),
        mecanicienId: z.string().min(1),
        dureeMinutes: z.number().int().positive(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Créneau invalide." }, { status: 400 });
      }

      const rdv = await replanifierRendezVous(token, {
        ...parsed.data,
        dateDebut: new Date(parsed.data.dateDebut),
        dateFin: new Date(parsed.data.dateFin),
      });
      await notifierModificationRDV(rdv.id);
      return NextResponse.json({ success: true, rdv });
    }

    const updated = await annulerRendezVous(token);
    await notifierAnnulationRDV(updated.id);
    return NextResponse.json({ success: true, rdv: await getRdvClientDetails(token) });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPLACEMENT_OCCUPE") {
      return NextResponse.json({ error: "Cet emplacement est déjà occupé. Choisissez une autre disponibilité." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return NextResponse.json({ error: "Rendez-vous introuvable." }, { status: 404 });
    }
    if (error instanceof Error && [
      "MODIFICATION_NON_AUTORISEE",
      "RESSOURCE_INDISPONIBLE",
      "CRENEAU_INVALIDE",
      "CONFLIT_REPLANIFICATION",
    ].includes(error.message)) {
      return NextResponse.json(
        { error: "La modification est impossible pour ce créneau. Vérifiez le délai et choisissez une autre disponibilité." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Le rendez-vous vient d'être modifié. Rechargez la page et réessayez." },
        { status: 409 }
      );
    }
    console.error("Erreur PATCH /api/rdv/[token]:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de l'annulation." },
      { status: 500 }
    );
  }
}
