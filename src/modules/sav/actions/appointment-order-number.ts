import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canManageSavAppointments } from "@/modules/sav/services/permissions";

const OrderNumberSchema = z.object({
  rdvId: z.string().min(1),
  numeroBonCommande: z.string().trim().max(100).transform((value) => value || null),
}).strict();

export async function PATCH(request: NextRequest) {
  const auth = await getAtelierApiUser(request);
  if (!auth.user) return auth.response;
  if (!canManageSavAppointments(auth.user.role)) {
    return NextResponse.json({ error: "Modification réservée à l'accueil et aux responsables SAV." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const parsed = OrderNumberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Numéro OR invalide (100 caractères maximum)." }, { status: 400 });
  }

  try {
    const rdv = await prisma.rendezVous.update({
      where: { id: parsed.data.rdvId },
      data: { numeroBonCommande: parsed.data.numeroBonCommande },
      select: { id: true, numeroBonCommande: true },
    });
    return NextResponse.json({ success: true, rdv });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    console.error("Erreur PATCH /api/sav/rdv/numero-or:", error);
    return NextResponse.json({ error: "Impossible d'enregistrer le numéro OR." }, { status: 500 });
  }
}
