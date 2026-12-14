import { connection, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET non configuré." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  try {
    const config = await prisma.configurationPointage.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
      select: { seuilVerificationHeures: true },
    });
    const seuil = new Date(Date.now() - config.seuilVerificationHeures * 60 * 60 * 1000);
    const result = await prisma.pointageZone.updateMany({
      where: { statut: "EN_COURS", entreeAt: { lt: seuil } },
      data: { statut: "A_VERIFIER" },
    });
    return NextResponse.json({ verifies: result.count, seuilHeures: config.seuilVerificationHeures });
  } catch (error) {
    console.error("Erreur POST /api/sav/pointage/cron:", error);
    return NextResponse.json({ error: "Impossible de vérifier les pointages ouverts." }, { status: 500 });
  }
}
