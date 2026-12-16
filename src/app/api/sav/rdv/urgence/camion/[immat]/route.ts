import { NextRequest, NextResponse } from "next/server";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { prisma } from "@/lib/prisma";
import { canCreateSavEmergency } from "@/modules/sav/services/permissions";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ immat: string }> }
) {
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canCreateSavEmergency(auth.user.role)) {
      return NextResponse.json({ error: "Recherche réservée à l'accueil et aux responsables SAV." }, { status: 403 });
    }

    const { immat } = await context.params;
    const immatNorm = decodeURIComponent(immat).trim().toUpperCase();
    if (!immatNorm) return NextResponse.json({ found: false });

    const camion = await prisma.camion.findFirst({
      where: { immatriculation: { equals: immatNorm, mode: "insensitive" } },
      select: {
        vin: true,
        marque: true,
        modele: true,
        kilometrage: true,
        client: {
          select: {
            raisonSociale: true,
            ice: true,
            gestionnaireNom: true,
            gestionnaireEmail: true,
            gestionnaireTel: true,
            chauffeurNom: true,
            chauffeurTel: true,
          },
        },
      },
    });

    if (!camion) return NextResponse.json({ found: false });
    return NextResponse.json({ found: true, camion, client: camion.client });
  } catch (error) {
    console.error("Erreur GET /api/sav/rdv/urgence/camion/[immat]:", error);
    return NextResponse.json({ error: "Erreur lors de la recherche du véhicule." }, { status: 500 });
  }
}
