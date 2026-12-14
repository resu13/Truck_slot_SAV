import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createReservationProof,
  matchesReservationCode,
  RESERVATION_VERIFICATION_COOKIE,
} from "@/lib/reservation-verification";

const ConfirmSchema = z.object({
  immatriculation: z.string().trim().min(4).max(20).transform((value) => value.toUpperCase()),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  code: z.string().regex(/^\d{6}$/),
});

const invalidCodeResponse = () =>
  NextResponse.json(
    { error: "Le code est invalide ou expiré. Demandez un nouveau code et réessayez." },
    { status: 400, headers: { "Cache-Control": "no-store" } }
  );

export async function POST(request: NextRequest) {
  const parsed = ConfirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalidCodeResponse();
  }

  const { immatriculation, email, code } = parsed.data;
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
      return invalidCodeResponse();
    }

    const challenge = await prisma.reservationVerification.findFirst({
      where: {
        camionId: camion.id,
        clientId: camion.clientId,
        expiresAt: { gt: now },
        verifiedAt: null,
        reservationUsedAt: null,
        attempts: { lt: 5 },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) return invalidCodeResponse();

    if (!matchesReservationCode(challenge.id, code, challenge.codeHash)) {
      await prisma.reservationVerification.updateMany({
        where: { id: challenge.id, attempts: { lt: 5 }, verifiedAt: null },
        data: { attempts: { increment: 1 } },
      });
      return invalidCodeResponse();
    }

    const expiresAt = Math.floor(challenge.expiresAt.getTime() / 1000);
    const proof = await createReservationProof({
      challengeId: challenge.id,
      clientId: camion.clientId,
      camionId: camion.id,
      expiresAt,
    });
    const claimed = await prisma.reservationVerification.updateMany({
      where: {
        id: challenge.id,
        clientId: camion.clientId,
        camionId: camion.id,
        expiresAt: { gt: now },
        verifiedAt: null,
        reservationUsedAt: null,
        attempts: { lt: 5 },
      },
      data: { verifiedAt: now },
    });
    if (claimed.count !== 1) return invalidCodeResponse();

    const response = NextResponse.json({ verified: true }, {
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(RESERVATION_VERIFICATION_COOKIE, proof, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/reservation",
      expires: challenge.expiresAt,
    });
    return response;
  } catch (error) {
    console.error("Erreur lors de la confirmation du code de réservation.", error);
    return NextResponse.json(
      { error: "La vérification est temporairement indisponible." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
