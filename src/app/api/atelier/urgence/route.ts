import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DUREES_INTERVENTION } from "@/lib/constants";
import {
  ConfigurationArrivee,
  LongueurType,
  StatutRDV,
  TypeContrat,
  TypeIntervention,
} from "@prisma/client";

const UrgenceSchema = z.object({
  immatriculation: z.string().min(4),
  marque: z.string().min(1).default("Poids Lourd"),
  modele: z.string().min(1).default("Urgence"),
  raisonSociale: z.string().min(1).default("Client Passage Urgence"),
  kilometrage: z.number().int().min(0).default(0),
  configurationArrivee: z.nativeEnum(ConfigurationArrivee).default("SOLO"),
  descriptionPanne: z.string().min(3),
  traveeId: z.string().min(1),
  mecanicienId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = UrgenceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données d'urgence invalides." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const immatNorm = d.immatriculation.trim().toUpperCase();

    let camion = await prisma.camion.findUnique({
      where: { immatriculation: immatNorm },
    });

    let clientId: string;
    let camionId: string;

    if (camion) {
      clientId = camion.clientId;
      camionId = camion.id;
      if (d.kilometrage > 0) {
        await prisma.camion.update({
          where: { id: camion.id },
          data: { kilometrage: d.kilometrage },
        });
      }
    } else {
      const client = await prisma.client.create({
        data: {
          raisonSociale: d.raisonSociale,
          gestionnaireNom: d.raisonSociale,
          gestionnaireEmail: "urgence@truckslot.sav",
          gestionnaireTel: "0000000000",
          typeContrat: TypeContrat.HORS_GARANTIE,
        },
      });
      clientId = client.id;

      const newCamion = await prisma.camion.create({
        data: {
          clientId,
          immatriculation: immatNorm,
          marque: d.marque,
          modele: d.modele,
          kilometrage: d.kilometrage,
          longueurType:
            d.configurationArrivee === "ATTELE"
              ? LongueurType.ATTELE
              : LongueurType.SOLO,
        },
      });
      camionId = newCamion.id;
    }

    const dateDebut = new Date();
    const dureeMinutes = DUREES_INTERVENTION.URGENCE;
    const dateFin = new Date(dateDebut.getTime() + dureeMinutes * 60 * 1000);
    const count = await prisma.rendezVous.count();
    const numeroTicket = `TS-URG-${String(count + 1).padStart(4, "0")}`;

    const rdv = await prisma.rendezVous.create({
      data: {
        numeroTicket,
        clientId,
        camionId,
        traveeId: d.traveeId,
        mecanicienId: d.mecanicienId,
        typeIntervention: TypeIntervention.URGENCE,
        configurationArrivee: d.configurationArrivee,
        descriptionPanne: d.descriptionPanne,
        dateDebut,
        dateFin,
        dureeMinutes,
        statut: StatutRDV.EN_COURS,
      },
      include: {
        client: true,
        camion: true,
        travee: true,
        mecanicien: true,
      },
    });

    return NextResponse.json({ success: true, rdv }, { status: 201 });
  } catch (error) {
    console.error("Erreur POST /api/atelier/urgence:", error);
    return NextResponse.json(
      { error: "Erreur lors de la création de l'urgence." },
      { status: 500 }
    );
  }
}
