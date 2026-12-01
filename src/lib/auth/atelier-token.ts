import { SignJWT, jwtVerify } from "jose";

export const ATELIER_SESSION_COOKIE = "truckslot_atelier_session";
export const ATELIER_SESSION_DURATION_SECONDS = 60 * 60 * 8;

export type AtelierRole = "CHEF_ATELIER" | "RECEPTIONNAIRE";

export interface AtelierSession {
  userId: string;
  role: AtelierRole;
}

function getSigningKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error("AUTH_SECRET doit être défini et contenir au moins 32 octets.");
  }
  return new TextEncoder().encode(secret);
}

export async function createAtelierToken(session: AtelierSession): Promise<string> {
  return new SignJWT({ role: session.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("truckslot-atelier")
    .setAudience("truckslot-atelier-session")
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${ATELIER_SESSION_DURATION_SECONDS}s`)
    .sign(getSigningKey());
}

export async function verifyAtelierToken(token: string): Promise<AtelierSession | null> {
  const key = getSigningKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: "truckslot-atelier",
      audience: "truckslot-atelier-session",
    });
    if (
      typeof payload.sub !== "string" ||
      (payload.role !== "CHEF_ATELIER" && payload.role !== "RECEPTIONNAIRE")
    ) {
      return null;
    }
    return { userId: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}
