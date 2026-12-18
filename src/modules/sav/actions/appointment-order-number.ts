import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canManageNumeroOR } from "@/modules/sav/services/permissions";
import { modificationORSchema } from "@/modules/sav/validators/or";

export async function PATCH(request: NextRequest) {
  const auth = await getAtelierApiUser(request);
  if (!auth.user) return auth.response;
  if (!canManageNumeroOR(auth.user.role)) {
    return NextResponse.json({ error: "Modification réservée à l'accueil et aux responsables SAV." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const parsed = modificationORSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Numéro OR invalide (100 caractères maximum)." }, { status: 400 });
  }

  try {
    const rdv = await prisma.$transaction(async (tx) => {
      const current = await tx.rendezVous.findUnique({
        where: { id: parsed.data.rdvId },
        select: { id: true, numeroOR: true },
      });
      if (!current) throw new Error("RDV_INCONNU");
      if (current.numeroOR?.trim() === parsed.data.numeroOR) {
        return current;
      }
      if (current.numeroOR?.trim() && !parsed.data.motif?.trim()) {
        throw new Error("MOTIF_OR_REQUIS");
      }
      const updated = await tx.rendezVous.update({
        where: { id: current.id },
        data: { numeroOR: parsed.data.numeroOR, orRenseigneAt: new Date(), orRenseigneParId: auth.user!.id },
        select: { id: true, numeroOR: true },
      });
      await tx.historiqueNumeroOR.create({
        data: {
          rendezVousId: current.id, ancienneValeur: current.numeroOR,
          nouvelleValeur: parsed.data.numeroOR, motif: parsed.data.motif || null, auteurId: auth.user!.id,
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, rdv: { ...rdv, numeroBonCommande: rdv.numeroOR } });
  } catch (error) {
    if (error instanceof Error && error.message === "RDV_INCONNU") {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "MOTIF_OR_REQUIS") {
      return NextResponse.json({ error: "Un motif est obligatoire pour modifier un numéro OR existant." }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Le dossier a été modifié simultanément. Actualisez et réessayez." }, { status: 409 });
    }
    console.error("Erreur PATCH /api/sav/rdv/numero-or:", error);
    return NextResponse.json({ error: "Impossible d'enregistrer le numéro OR." }, { status: 500 });
  }
}
