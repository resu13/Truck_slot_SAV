import { createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export const RESERVATION_VERIFICATION_COOKIE = "truckslot_reservation_proof";
export const RESERVATION_VERIFICATION_TTL_SECONDS = 10 * 60;

export interface ReservationVerificationProof {
  challengeId: string;
  clientId: string;
  camionId: string;
  expiresAt: number;
}

function getSigningKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error("AUTH_SECRET doit être défini et contenir au moins 32 octets.");
  }
  return new TextEncoder().encode(secret);
}

export function hashReservationCode(challengeId: string, code: string): string {
  return createHmac("sha256", getSigningKey())
    .update(`truckslot-reservation-code:${challengeId}:${code}`)
    .digest("hex");
}

export function matchesReservationCode(challengeId: string, code: string, storedHash: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  const candidate = Buffer.from(hashReservationCode(challengeId, code), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return candidate.length === stored.length && timingSafeEqual(candidate, stored);
}

export async function createReservationProof(
  proof: ReservationVerificationProof
): Promise<string> {
  return new SignJWT({
    challengeId: proof.challengeId,
    clientId: proof.clientId,
    camionId: proof.camionId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("truckslot-reservation")
    .setAudience("truckslot-reservation-proof")
    .setSubject(proof.camionId)
    .setIssuedAt()
    .setExpirationTime(proof.expiresAt)
    .sign(getSigningKey());
}

export async function verifyReservationProof(token: string): Promise<ReservationVerificationProof | null> {
  try {
    const { payload } = await jwtVerify(token, getSigningKey(), {
      algorithms: ["HS256"],
      issuer: "truckslot-reservation",
      audience: "truckslot-reservation-proof",
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.challengeId !== "string" ||
      typeof payload.clientId !== "string" ||
      typeof payload.camionId !== "string" ||
      payload.sub !== payload.camionId ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    return {
      challengeId: payload.challengeId,
      clientId: payload.clientId,
      camionId: payload.camionId,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}
