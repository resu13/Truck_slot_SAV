import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";

export async function GET(
  request: Request,
  context: { params: Promise<{ rdvId: string }> }
) {
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;

    const { rdvId } = await context.params;
    const rdv = await prisma.rendezVous.findUnique({
      where: { id: rdvId },
      select: { photoUrl: true },
    });
    if (!rdv) {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    return NextResponse.json({ photoUrl: rdv.photoUrl });
  } catch (error) {
    console.error("Erreur GET /api/atelier/photo/[rdvId]:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement de la photo." },
      { status: 500 }
    );
  }
}
