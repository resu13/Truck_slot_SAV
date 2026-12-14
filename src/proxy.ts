import { NextRequest, NextResponse } from "next/server";
import {
  ATELIER_SESSION_COOKIE,
  verifyAtelierToken,
  type AtelierSession,
} from "@/lib/auth/atelier-token";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";
import { canConfigureSavWorkshop } from "@/modules/sav/services/permissions";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/atelier/") || pathname.startsWith("/api/sav/");

  if (
    pathname === "/api/atelier/pointage/cron" ||
    pathname === "/api/sav/pointage/cron"
  ) {
    return NextResponse.next();
  }

  if (pathname === "/atelier/login") return NextResponse.next();

  let session: AtelierSession | null;
  try {
    const token = request.cookies.get(ATELIER_SESSION_COOKIE)?.value;
    session = token ? await verifyAtelierToken(token) : null;
  } catch (error) {
    console.error("Configuration de session atelier invalide:", error);
    if (isApi || request.method !== "GET") {
      return NextResponse.json(
        { error: "La configuration de session atelier est invalide." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return new NextResponse("La configuration de session atelier est invalide.", { status: 503 });
  }

  if (!session) {
    if (isApi || request.method !== "GET") {
      return NextResponse.json(
        { error: "Authentification atelier requise." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.redirect(new URL("/atelier/login", request.url));
  }

  const isSettingsRoute =
    pathname === "/atelier/parametres" ||
    pathname.startsWith("/atelier/parametres/");
  const isEnquetesRoute =
    pathname === "/atelier/enquetes" ||
    pathname.startsWith("/atelier/enquetes/") ||
    pathname.startsWith("/api/atelier/enquetes/");
  const isHistoriqueRoute =
    pathname === "/atelier/historique" ||
    pathname.startsWith("/atelier/historique/") ||
    pathname.startsWith("/api/atelier/historique/");
  const hasSectionAccess = isSettingsRoute
    ? canConfigureSavWorkshop(session.role)
    : hasAtelierManagementAccess(session.role);
  if ((isSettingsRoute || isEnquetesRoute || isHistoriqueRoute) && !hasSectionAccess) {
    if (isApi || request.method !== "GET") {
      return NextResponse.json(
        { error: "Cette section est réservée aux responsables atelier." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.redirect(new URL("/sav/rdv", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/atelier/:path*", "/api/atelier/:path*", "/sav/:path*", "/api/sav/:path*"],
};
