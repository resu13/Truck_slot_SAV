import { connection, NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAtelierApiUser } from "@/lib/auth/atelier-api-guard";
import { canAccessSavSection } from "@/modules/sav/services/permissions";
import { libelleEmplacement, typesZonesFiltre } from "@/modules/sav/services/emplacements";

function csvCell(value: string | number | null): string {
  const raw = value === null ? "" : String(value);
  const text = typeof value === "string" && /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  await connection();
  try {
    const auth = await getAtelierApiUser(request);
    if (!auth.user) return auth.response;
    if (!canAccessSavSection(auth.user.role, "dg")) {
      return NextResponse.json({ error: "Export réservé à la direction." }, { status: 403 });
    }
    const type = request.nextUrl.searchParams.get("type");
    const typesZones = type ? typesZonesFiltre(type) : null;
    if (type && !typesZones) {
      return NextResponse.json({ error: "Type de zone invalide." }, { status: 400 });
    }
    const days = request.nextUrl.searchParams.get("period") === "trimestre" ? 90
      : request.nextUrl.searchParams.get("period") === "mois" ? 30 : 7;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const sessions = await prisma.pointageZone.findMany({
      where: {
        entreeAt: { gte: since },
        ...(typesZones ? { zone: { type: { in: typesZones } } } : {}),
      },
      orderBy: { entreeAt: "desc" },
      include: {
        camion: { select: { immatriculation: true } },
        zone: { select: { type: true, nom: true } },
        rendezVous: { select: { numeroTicket: true } },
      },
    });
    const rows = [
      ["Date entrée", "Ticket", "Immatriculation", "Zone", "Intervention", "Prévu RDV (min)", "Estimé initial (min)", "Estimé courant (min)", "Écart planification (min)", "Réel (min)", "Écart exécution (min)", "Statut"],
      ...sessions.map((session) => [
        session.entreeAt.toISOString(),
        session.rendezVous?.numeroTicket ?? "URGENCE",
        session.camion.immatriculation,
        `${libelleEmplacement(session.zone.type)} ${session.zone.nom}`,
        session.typeIntervention,
        session.tempsPrevuRdvMin,
        session.estimationInitialeMin,
        session.estimationCouranteMin,
        session.ecartPlanificationMin,
        session.dureeReelleMin,
        session.ecartExecutionMin,
        session.statut,
      ]),
    ].map((row) => row.map(csvCell).join(";")).join("\r\n");
    return new NextResponse(`\uFEFF${rows}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="truckslot-pointages-${days}j.csv"`,
      },
    });
  } catch (error) {
    console.error("Erreur GET /api/sav/pointage/export:", error);
    return NextResponse.json({ error: "Impossible de générer l'export CSV." }, { status: 500 });
  }
}
