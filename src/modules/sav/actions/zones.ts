import { connection, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canConfigureSavWorkshop } from "@/modules/sav/services/permissions";
import { zoneSchema } from "@/modules/sav/schemas/pointage";

export async function POST(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canConfigureSavWorkshop(auth.user.role)) {
      return NextResponse.json({ error: "Seul un responsable peut configurer les zones." }, { status: 403 });
    }
    const parsed = zoneSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Nom ou type de zone invalide." }, { status: 400 });
    }
    if (parsed.data.type === "TRAVEE" && !parsed.data.traveeId) {
      return NextResponse.json({ error: "Une travée TruckSlot doit être sélectionnée." }, { status: 400 });
    }
    const zone = await prisma.zoneAtelier.create({
      data: {
        nom: parsed.data.nom,
        type: parsed.data.type,
        traveeId: parsed.data.traveeId ?? null,
      },
    });
    return NextResponse.json({ success: true, zone }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Une zone de ce type porte déjà ce nom." }, { status: 409 });
    }
    console.error("Erreur POST /api/sav/pointage/zones:", error);
    return NextResponse.json({ error: "Impossible de créer la zone." }, { status: 500 });
  }
}
