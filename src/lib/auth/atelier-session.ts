import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  ATELIER_SESSION_COOKIE,
  ATELIER_SESSION_DURATION_SECONDS,
  createAtelierToken,
  verifyAtelierToken,
  type AtelierRole,
} from "./atelier-token";

export interface CurrentAtelierUser {
  id: string;
  nom: string;
  email: string;
  role: AtelierRole;
}

export async function getCurrentAtelierUser(): Promise<CurrentAtelierUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ATELIER_SESSION_COOKIE)?.value;
  return getAtelierUserFromToken(token ?? null);
}

export async function getAtelierUserFromToken(token: string | null): Promise<CurrentAtelierUser | null> {
  if (!token) return null;
  const session = await verifyAtelierToken(token);
  if (!session) return null;

  const user = await prisma.utilisateurAtelier.findUnique({
    where: { id: session.userId },
    select: { id: true, nom: true, email: true, role: true, actif: true },
  });
  if (!user || !user.actif || user.role !== session.role) return null;
  return { id: user.id, nom: user.nom, email: user.email, role: user.role };
}

export async function createAtelierSession(user: CurrentAtelierUser): Promise<void> {
  const token = await createAtelierToken({ userId: user.id, role: user.role });
  const cookieStore = await cookies();
  cookieStore.set(ATELIER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ATELIER_SESSION_DURATION_SECONDS,
  });
}

export async function destroyAtelierSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ATELIER_SESSION_COOKIE);
}
