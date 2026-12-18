import { NextRequest, NextResponse } from "next/server";
import {
  ConfigurationArrivee,
  LongueurType,
  Prisma,
  StatutRDV,
  TypeContrat,
  TypeIntervention,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DUREES_INTERVENTION } from "@/lib/constants";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canCreateSavEmergency } from "@/modules/sav/services/permissions";
import { assertTraveeHasNoActivePointage, occupyingAppointments } from "@/lib/workshop-occupancy";
import { assertReportResourcesAvailable } from "@/lib/planning-reports";
import { numeroORSchema } from "@/modules/sav/validators/or";

const UrgenceSchema = z.object({
  immatriculation: z.string().trim().min(4).max(20),
  vin: z.string().trim().max(40).optional(),
  marque: z.string().trim().min(1).max(80).default("MAN"),
  modele: z.string().trim().min(1).max(80).default("TGX"),
  raisonSociale: z.string().trim().min(2).max(160),
  ice: z.string().trim().max(40).optional(),
  gestionnaireNom: z.string().trim().min(2).max(120),
  gestionnaireEmail: z.string().email().max(254),
  gestionnaireTel: z.string().trim().min(6).max(40),
  chauffeurNom: z.string().trim().max(120).optional(),
  chauffeurTel: z.string().trim().max(40).optional(),
  numeroOR: numeroORSchema.optional(),
  numeroBonCommande: numeroORSchema.optional(),
  kilometrage: z.number().int().min(0).default(0),
  configurationArrivee: z.nativeEnum(ConfigurationArrivee).default("SOLO"),
  descriptionPanne: z.string().trim().min(3).max(4000),
  traveeId: z.string().min(1),
  mecanicienId: z.string().min(1).nullable().optional().default(null),
}).refine((value) => Boolean(value.numeroOR ?? value.numeroBonCommande), {
  message: "Le numéro OR est obligatoire.",
  path: ["numeroOR"],
}).refine((value) => !value.numeroOR || !value.numeroBonCommande || value.numeroOR === value.numeroBonCommande, {
  message: "Les numéros OR ne correspondent pas.",
  path: ["numeroOR"],
});

export async function POST(request: NextRequest) {
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canCreateSavEmergency(auth.user.role)) {
      return NextResponse.json({ error: "Création d'une urgence réservée à l'accueil et aux responsables SAV." }, { status: 403 });
    }

    const parsed = UrgenceSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données d'urgence invalides.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const numeroOR = data.numeroOR ?? data.numeroBonCommande;
    if (!numeroOR) {
      return NextResponse.json({ error: "Le numéro OR est obligatoire." }, { status: 400 });
    }
    const immatriculation = data.immatriculation.toUpperCase();
    const rdv = await prisma.$transaction(async (tx) => {
      const dateDebut = new Date();
      const dureeMinutes = DUREES_INTERVENTION.URGENCE;
      const dateFin = new Date(dateDebut.getTime() + dureeMinutes * 60_000);
      const travee = await tx.travee.findFirst({
        where: {
          id: data.traveeId,
          estActive: true,
          ...(data.configurationArrivee === ConfigurationArrivee.ATTELE ? { accepteAttele: true } : {}),
        },
        select: { id: true },
      });
      if (!travee) throw new Error("TRAVEE_INDISPONIBLE");

      await assertTraveeHasNoActivePointage(tx, travee.id);
      await assertReportResourcesAvailable(tx, dateDebut, dateFin, {
        traveeId: travee.id, mecanicienId: data.mecanicienId,
      });
      const conflitTravee = await tx.rendezVous.findFirst({
        where: {
          traveeId: travee.id,
          ...occupyingAppointments(dateDebut, dateFin),
        },
        select: { id: true },
      });
      if (conflitTravee) throw new Error("EMPLACEMENT_OCCUPE");

      if (data.mecanicienId) {
        const mecanicien = await tx.mecanicien.findFirst({
          where: { id: data.mecanicienId, estActif: true, estDisponible: true },
          select: { id: true },
        });
        if (!mecanicien) throw new Error("TECHNICIEN_INDISPONIBLE");
        const [conflitMecanicien, indisponibilite] = await Promise.all([
          tx.rendezVous.findFirst({
            where: {
              mecanicienId: mecanicien.id,
              ...occupyingAppointments(dateDebut, dateFin),
            },
            select: { id: true },
          }),
          tx.indisponibiliteMecanicien.findFirst({
            where: {
              mecanicienId: mecanicien.id,
              dateDebut: { lt: dateFin },
              dateFin: { gt: dateDebut },
            },
            select: { id: true },
          }),
        ]);
        if (conflitMecanicien || indisponibilite) throw new Error("TECHNICIEN_INDISPONIBLE");
      }

      let camion = await tx.camion.findUnique({ where: { immatriculation } });
      let clientId: string;
      if (camion) {
        clientId = camion.clientId;
        await tx.client.update({
          where: { id: clientId },
          data: {
            chauffeurNom: data.chauffeurNom || null,
            chauffeurTel: data.chauffeurTel || null,
          },
        });
        camion = await tx.camion.update({
          where: { id: camion.id },
          data: {
            kilometrage: data.kilometrage || camion.kilometrage,
            vin: data.vin || camion.vin,
          },
        });
      } else {
        const client = await tx.client.create({
          data: {
            raisonSociale: data.raisonSociale,
            ice: data.ice || null,
            gestionnaireNom: data.gestionnaireNom,
            gestionnaireEmail: data.gestionnaireEmail,
            gestionnaireTel: data.gestionnaireTel,
            chauffeurNom: data.chauffeurNom || null,
            chauffeurTel: data.chauffeurTel || null,
            typeContrat: TypeContrat.HORS_GARANTIE,
          },
        });
        clientId = client.id;
        camion = await tx.camion.create({
          data: {
            clientId,
            immatriculation,
            vin: data.vin || null,
            marque: data.marque,
            modele: data.modele,
            kilometrage: data.kilometrage,
            longueurType: data.configurationArrivee === "ATTELE" ? LongueurType.ATTELE : LongueurType.SOLO,
          },
        });
      }

      const numeroTicket = `MAN-URG-${new Date().getFullYear()}-${String((await tx.rendezVous.count()) + 1).padStart(4, "0")}`;
      return tx.rendezVous.create({
        data: {
          numeroTicket,
          numeroOR,
          orRenseigneAt: new Date(),
          orRenseigneParId: auth.user!.id,
          clientId,
          camionId: camion.id,
          traveeId: travee.id,
          mecanicienId: data.mecanicienId,
          typeIntervention: TypeIntervention.URGENCE,
          configurationArrivee: data.configurationArrivee,
          descriptionPanne: data.descriptionPanne,
          dateDebut,
          dateFin,
          dureeMinutes,
          kilometrageAuRdv: data.kilometrage,
          tempsPrevuRdvMin: dureeMinutes,
          heureRestitutionPrevue: dateFin,
          statut: StatutRDV.EN_COURS,
        },
        include: { client: true, camion: true, travee: true, mecanicien: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, rdv: { ...rdv, numeroBonCommande: rdv.numeroOR } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPLACEMENT_OCCUPE") {
      return NextResponse.json({ error: "Cet emplacement est déjà occupé. Choisissez un emplacement libre." }, { status: 409 });
    }
    if (error instanceof Error && ["TRAVEE_INDISPONIBLE", "TECHNICIEN_INDISPONIBLE"].includes(error.message)) {
      return NextResponse.json(
        { error: "L'emplacement ou le technicien vient d'être affecté. Actualisez les disponibilités." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Le planning a été modifié simultanément. Actualisez les disponibilités." },
        { status: 409 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Ce véhicule ou numéro de dossier existe déjà. Actualisez et réessayez." },
        { status: 409 }
      );
    }
    console.error("Erreur POST /api/sav/rdv/urgence:", error);
    return NextResponse.json(
      { error: "Erreur lors de la création de l'urgence." },
      { status: 500 }
    );
  }
}
