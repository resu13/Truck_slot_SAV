import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Bell, Clock3, Settings2, Users } from "lucide-react";
import { ATELIER_ADRESSE, ATELIER_NOM, ATELIER_HORAIRES, DUREES_INTERVENTION } from "@/lib/constants";
import { getNotificationsMode } from "@/lib/notifications/mode";
import { prisma } from "@/lib/prisma";
import { SettingsPanel } from "./SettingsPanel";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { SavNavbar } from "@/modules/sav/components/SavNavbar";
import { canConfigureSavWorkshop } from "@/modules/sav/services/permissions";

export default function AtelierParametresPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 p-8 text-center text-slate-500">Chargement des ressources atelier…</div>}>
      <SettingsData />
    </Suspense>
  );
}

async function SettingsData() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  if (!canConfigureSavWorkshop(user.role)) redirect("/sav/rdv");
  const maintenant = new Date();
  const [travees, zones, mecaniciens] = await Promise.all([
    prisma.travee.findMany({ orderBy: { nom: "asc" } }),
    prisma.zoneAtelier.findMany({
      where: { type: { in: ["POSTE", "FOSSE"] } },
      orderBy: [{ type: "asc" }, { nom: "asc" }],
    }),
    prisma.mecanicien.findMany({
      orderBy: { nom: "asc" },
      include: {
        indisponibilites: {
          where: { dateFin: { gte: maintenant } },
          orderBy: { dateDebut: "asc" },
        },
      },
    }),
  ]);
  const notificationsMode = getNotificationsMode();
  const configPointage = await prisma.configurationPointage.findUnique({
    where: { id: 1 },
    select: { seuilVerificationHeures: true },
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <SavNavbar userName={user.nom} userRole={user.role} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <h1 className="text-xl font-bold text-slate-900">Configuration des ressources atelier</h1>
        <nav aria-label="Sections de configuration" className="sticky top-0 z-10 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#emplacements">Travées, postes et fosses</a>
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#equipe">Équipe technique</a>
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#configuration">Atelier & notifications</a>
        </nav>
        <SettingsPanel
          travees={travees.map(({ id, nom, accepteAttele, estActive }) => ({ id, nom, accepteAttele, estActive }))}
          zones={zones.map(({ id, nom, type, active }) => ({ id, nom, type: type as "POSTE" | "FOSSE", active }))}
          mecaniciens={mecaniciens.map((mecanicien) => ({
            id: mecanicien.id,
            nom: mecanicien.nom,
            specialite: mecanicien.specialite,
            estActif: mecanicien.estActif,
            indisponibilites: mecanicien.indisponibilites.map((absence) => ({
              id: absence.id,
              dateDebut: absence.dateDebut.toISOString(),
              dateFin: absence.dateFin.toISOString(),
              motif: absence.motif,
            })),
          }))}
          atelierNom={ATELIER_NOM}
          atelierAdresse={ATELIER_ADRESSE}
          notificationsMode={notificationsMode}
          horaires={ATELIER_HORAIRES}
          durees={DUREES_INTERVENTION}
          seuilVerificationHeures={configPointage?.seuilVerificationHeures ?? 12}
        />
      </main>
    </div>
  );
}
