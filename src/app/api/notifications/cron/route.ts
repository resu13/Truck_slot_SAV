import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { StatutRDV } from "@prisma/client";
import { notifierRappelJMoinsUn } from "@/lib/notifications/notification-service";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET non configuré" }, { status: 503 });
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const demainDebut = new Date();
  demainDebut.setDate(demainDebut.getDate() + 1);
  demainDebut.setHours(0, 0, 0, 0);

  const demainFin = new Date(demainDebut);
  demainFin.setHours(23, 59, 59, 999);

  const rdvs = await prisma.rendezVous.findMany({
    where: {
      dateDebut: { gte: demainDebut, lte: demainFin },
      statut: StatutRDV.CONFIRME,
    },
    select: { id: true },
  });

  let traites = 0;
  let erreurs = 0;

  for (const rdv of rdvs) {
    try {
      await notifierRappelJMoinsUn(rdv.id);
      traites++;
    } catch {
      erreurs++;
    }
  }

  return NextResponse.json({ traites, erreurs, total: rdvs.length });
}
