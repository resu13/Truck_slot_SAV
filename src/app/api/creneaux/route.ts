import { NextRequest, NextResponse } from "next/server";
import { getAvailableSlots } from "@/lib/scheduling-engine";
import { ConfigurationArrivee, TypeIntervention } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dateStr = searchParams.get("date");
    const typeIntervention = searchParams.get("typeIntervention") as TypeIntervention | null;
    const configurationArrivee =
      (searchParams.get("configurationArrivee") as ConfigurationArrivee | null) ?? "SOLO";

    if (!dateStr || !typeIntervention) {
      return NextResponse.json(
        { error: "Paramètres 'date' et 'typeIntervention' requis." },
        { status: 400 }
      );
    }

    if (!Object.values(TypeIntervention).includes(typeIntervention)) {
      return NextResponse.json(
        { error: "Type d'intervention invalide." },
        { status: 400 }
      );
    }

    if (!Object.values(ConfigurationArrivee).includes(configurationArrivee)) {
      return NextResponse.json(
        { error: "Configuration d'arrivée invalide." },
        { status: 400 }
      );
    }

    const date = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(date.getTime())) {
      return NextResponse.json({ error: "Date invalide." }, { status: 400 });
    }

    const creneaux = await getAvailableSlots({
      date,
      typeIntervention,
      configurationArrivee,
    });

    return NextResponse.json({ creneaux });
  } catch (error) {
    console.error("Erreur GET /api/creneaux:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors du calcul des créneaux." },
      { status: 500 }
    );
  }
}
