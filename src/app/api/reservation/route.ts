import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { reserverCreneau } from "@/lib/scheduling-engine";
import { notifierConfirmationRDV } from "@/lib/notifications/notification-service";
import {
  ConfigurationArrivee,
  LongueurType,
  TypeContrat,
  TypeIntervention,
} from "@prisma/client";

const ReservationSchema = z.object({
  clientId: z.string().optional(),
  camionId: z.string().optional(),
  newClient: z
    .object({
      raisonSociale: z.string().min(2),
      gestionnaireNom: z.string().min(2),
      gestionnaireEmail: z.string().email(),
      gestionnaireTel: z.string().min(6),
      chauffeurNom: z.string().optional(),
      chauffeurTel: z.string().optional(),
    })
    .optional(),
  newCamion: z
    .object({
      immatriculation: z.string().min(4),
      marque: z.string().min(2),
      modele: z.string().min(1),
      kilometrage: z.number().int().min(0),
      longueurType: z.nativeEnum(LongueurType),
    })
    .optional(),
  kilometrage: z.number().int().min(0).optional(),
  typeIntervention: z.nativeEnum(TypeIntervention),
  configurationArrivee: z.nativeEnum(ConfigurationArrivee),
  descriptionPanne: z.string().min(3),
  photoUrl: z.string().nullable().optional(),
  traveeId: z.string().min(1),
  mecanicienId: z.string().min(1),
  dateDebut: z.string().datetime(),
  dateFin: z.string().datetime(),
  dureeMinutes: z.number().int().positive(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = ReservationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données de réservation invalides.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let clientId = data.clientId;
    let camionId = data.camionId;

    if (!clientId) {
      if (!data.newClient) {
        return NextResponse.json(
          { error: "Informations client requises." },
          { status: 400 }
        );
      }
      const createdClient = await prisma.client.create({
        data: {
          raisonSociale: data.newClient.raisonSociale,
          gestionnaireNom: data.newClient.gestionnaireNom,
          gestionnaireEmail: data.newClient.gestionnaireEmail,
          gestionnaireTel: data.newClient.gestionnaireTel,
          chauffeurNom: data.newClient.chauffeurNom || null,
          chauffeurTel: data.newClient.chauffeurTel || null,
          typeContrat: TypeContrat.HORS_GARANTIE,
        },
      });
      clientId = createdClient.id;
    }

    if (!camionId) {
      if (!data.newCamion) {
        return NextResponse.json(
          { error: "Informations véhicule requises." },
          { status: 400 }
        );
      }
      const immatNorm = data.newCamion.immatriculation.trim().toUpperCase();
      const existing = await prisma.camion.findUnique({
        where: { immatriculation: immatNorm },
      });
      if (existing) {
        camionId = existing.id;
      } else {
        const createdCamion = await prisma.camion.create({
          data: {
            clientId,
            immatriculation: immatNorm,
            marque: data.newCamion.marque,
            modele: data.newCamion.modele,
            kilometrage: data.kilometrage ?? data.newCamion.kilometrage,
            longueurType: data.newCamion.longueurType,
          },
        });
        camionId = createdCamion.id;
      }
    } else if (typeof data.kilometrage === "number") {
      await prisma.camion.update({
        where: { id: camionId },
        data: { kilometrage: data.kilometrage },
      });
    }

    const rdv = await reserverCreneau({
      clientId,
      camionId,
      traveeId: data.traveeId,
      mecanicienId: data.mecanicienId,
      typeIntervention: data.typeIntervention,
      configurationArrivee: data.configurationArrivee,
      descriptionPanne: data.descriptionPanne,
      photoUrl: data.photoUrl,
      dateDebut: new Date(data.dateDebut),
      dateFin: new Date(data.dateFin),
      dureeMinutes: data.dureeMinutes,
    });

    await notifierConfirmationRDV(rdv.id);

    return NextResponse.json({ success: true, rdv }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === "CONFLIT_TRAVEE" || error.message === "CONFLIT_MECANICIEN")) {
      return NextResponse.json(
        {
          error:
            "Ce créneau vient d'être réservé par un autre client. Veuillez en choisir un autre.",
        },
        { status: 409 }
      );
    }
    console.error("Erreur POST /api/reservation:", error);
    return NextResponse.json(
      { error: "Erreur serveur lors de la création du rendez-vous." },
      { status: 500 }
    );
  }
}
