import { randomInt, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { envoyerEmailAtelier } from "@/lib/notifications/email-service";
import { hashReservationCode } from "@/lib/reservation-verification";

const RequestSchema = z.object({
  immatriculation: z.string().trim().min(4).max(20).transform((value) => value.toUpperCase()),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
});

const genericResponse = () =>
  NextResponse.json(
    { message: "Si le véhicule et l’adresse correspondent, un code sera envoyé au contact enregistré." },
    { status: 202, headers: { "Cache-Control": "no-store" } }
  );

export async function POST(request: NextRequest) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Informations de vérification invalides." }, { status: 400 });
  }

  const { immatriculation, email } = parsed.data;
  const now = new Date();
  try {
    const camion = await prisma.camion.findFirst({
      where: { immatriculation: { equals: immatriculation, mode: "insensitive" } },
      select: {
        id: true,
        clientId: true,
        client: { select: { gestionnaireEmail: true } },
      },
    });

    if (!camion || camion.client.gestionnaireEmail.trim().toLowerCase() !== email) {
      return genericResponse();
    }

    const challenge = await prisma.$transaction(async (tx) => {
      await tx.reservationVerification.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      const recentRequests = await tx.reservationVerification.count({
        where: {
          camionId: camion.id,
          createdAt: { gte: new Date(now.getTime() - 15 * 60_000) },
        },
      });
      if (recentRequests >= 3) return null;

      const id = randomUUID();
      const code = String(randomInt(100_000, 1_000_000));
      const expiresAt = new Date(now.getTime() + 10 * 60_000);
      await tx.reservationVerification.create({
        data: {
          id,
          clientId: camion.clientId,
          camionId: camion.id,
          codeHash: hashReservationCode(id, code),
          expiresAt,
        },
      });
      return { id, code, expiresAt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!challenge) return genericResponse();

    const result = await envoyerEmailAtelier({
      to: email,
      subject: "Code de vérification — réservation TruckSlot SAV",
      text: `Votre code de vérification est ${challenge.code}. Il expire dans 10 minutes et ne peut être utilisé qu’une seule fois.`,
      html: `<p>Votre code de vérification TruckSlot SAV :</p><p style="font-size:28px;font-weight:700;letter-spacing:5px">${challenge.code}</p><p>Il expire dans 10 minutes et ne peut être utilisé qu’une seule fois.</p>`,
    });
    if (!result.success) {
      console.error("Échec d'envoi du code de vérification de réservation.");
    }
    return genericResponse();
  } catch (error) {
    console.error("Erreur lors de la demande de vérification de réservation.", error);
    return genericResponse();
  }
}
