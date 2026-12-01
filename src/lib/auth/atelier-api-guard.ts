import { NextResponse } from "next/server";
import { getAtelierUserFromToken } from "./atelier-session";
import { ATELIER_SESSION_COOKIE } from "./atelier-token";

export async function getAtelierApiUser(request: Request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const sessionCookie = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${ATELIER_SESSION_COOKIE}=`));
  const token = sessionCookie?.slice(ATELIER_SESSION_COOKIE.length + 1) ?? null;
  const user = await getAtelierUserFromToken(token);
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "Authentification atelier requise." }, { status: 401 }),
    };
  }
  return { user, response: null };
}
