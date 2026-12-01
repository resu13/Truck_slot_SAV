import { NextRequest, NextResponse } from "next/server";
import { Prisma, TypeContrat, TypeIntervention, LongueurType, ConfigurationArrivee } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DUREES_INTERVENTION } from "@/lib/constants";
import { reserverCreneauDansTransaction } from "@/lib/scheduling-engine";
import { notifierConfirmationRDV } from "@/lib/notifications/notification-service";

const ReservationSchema = z.object({
  clientId: z.string().optional(),
  camionId: z.string().optional(),
  newClient: z.object({
    raisonSociale: z.string().trim().min(2).max(160),
    ice: z.string().trim().max(40).optional(),
    gestionnaireNom: z.string().trim().min(2).max(120),
    gestionnaireEmail: z.string().email().max(254),
    gestionnaireTel: z.string().trim().min(6).max(40),
    chauffeurNom: z.string().trim().max(120).optional(),
    chauffeurTel: z.string().trim().max(40).optional(),
  }).optional(),
  chauffeurNom: z.string().trim().max(120).optional(),
  chauffeurTel: z.string().trim().max(40).optional(),
  newCamion: z.object({
    immatriculation: z.string().trim().min(4).max(20),
    vin: z.string().trim().max(40).optional(),
    marque: z.string().trim().min(2).max(80),
    modele: z.string().trim().min(1).max(80),
    kilometrage: z.number().int().min(0),
    longueurType: z.nativeEnum(LongueurType),
  }).optional(),
  kilometrage: z.number().int().min(0),
  typeIntervention: z.nativeEnum(TypeIntervention),
  configurationArrivee: z.nativeEnum(ConfigurationArrivee),
  descriptionPanne: z.string().trim().min(3).max(4000),
  photoUrl: z.string().max(3_000_000).nullable().optional(),
  traveeId: z.string().min(1),
  mecanicienId: z.string().min(1),
  dateDebut: z.string().datetime(),
  dateFin: z.string().datetime(),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = ReservationSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données de réservation invalides.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const hasExistingVehicle = Boolean(data.clientId || data.camionId);
    if (
      (hasExistingVehicle && (!data.clientId || !data.camionId || data.newClient || data.newCamion)) ||
      (!hasExistingVehicle && (!data.newClient || !data.newCamion))
    ) {
      return NextResponse.json(
        { error: "Les informations du client et du véhicule sont incomplètes." },
        { status: 400 }
      );
    }

    const rdv = await prisma.$transaction(async (tx) => {
      let clientId: string;
      let camionId: string;

      if (data.clientId && data.camionId) {
        const camion = await tx.camion.findUnique({ where: { id: data.camionId } });
        if (!camion || camion.clientId !== data.clientId) {
          throw new Error("VEHICULE_INCONNU");
        }
        clientId = data.clientId;
        camionId = data.camionId;
        await tx.camion.update({
          where: { id: camionId },
          data: { kilometrage: data.kilometrage },
        });
        await tx.client.update({
          where: { id: clientId },
          data: {
            chauffeurNom: data.chauffeurNom || null,
            chauffeurTel: data.chauffeurTel || null,
          },
        });
      } else {
        const client = await tx.client.create({
          data: {
            raisonSociale: data.newClient!.raisonSociale,
            ice: data.newClient!.ice || null,
            gestionnaireNom: data.newClient!.gestionnaireNom,
            gestionnaireEmail: data.newClient!.gestionnaireEmail,
            gestionnaireTel: data.newClient!.gestionnaireTel,
            chauffeurNom: data.newClient!.chauffeurNom || null,
            chauffeurTel: data.newClient!.chauffeurTel || null,
            typeContrat: TypeContrat.HORS_GARANTIE,
          },
        });

        const immatriculation = data.newCamion!.immatriculation.toUpperCase();
        const existingCamion = await tx.camion.findUnique({ where: { immatriculation } });
        if (existingCamion) throw new Error("IMMATRICULATION_DEJA_ENREGISTREE");
        const camion = await tx.camion.create({
          data: {
            clientId: client.id,
            immatriculation,
            vin: data.newCamion!.vin || null,
            marque: data.newCamion!.marque,
            modele: data.newCamion!.modele,
            kilometrage: data.kilometrage,
            longueurType: data.newCamion!.longueurType,
          },
        });
        clientId = client.id;
        camionId = camion.id;
      }

      return reserverCreneauDansTransaction(tx, {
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
        dureeMinutes: DUREES_INTERVENTION[data.typeIntervention],
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    await notifierConfirmationRDV(rdv.id);
    return NextResponse.json({ success: true, rdv }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && [
      "CONFLIT_TRAVEE",
      "CONFLIT_MECANICIEN",
      "RESSOURCE_INDISPONIBLE",
      "CRENEAU_INVALIDE",
      "IMMATRICULATION_DEJA_ENREGISTREE",
      "VEHICULE_INCONNU",
    ].includes(error.message)) {
      return NextResponse.json(
        { error: "Ce créneau ou ce véhicule n'est plus disponible. Vérifiez les informations et réessayez." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Ce créneau vient d'être réservé. Veuillez en choisir un autre." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Un véhicule ou un identifiant client identique est déjà enregistré." },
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
