import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ArrowLeft, Bell, Clock3, Settings2, Users, Wrench } from "lucide-react";
import { ATELIER_ADRESSE, ATELIER_NOM, ATELIER_HORAIRES, DUREES_INTERVENTION } from "@/lib/constants";
import { getNotificationsMode } from "@/lib/notifications/mode";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { SettingsPanel } from "./SettingsPanel";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";
import { LogoutButton } from "../LogoutButton";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";

export default function AtelierParametresPage() {
  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-[#1e3a5f] px-4 py-4 text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CompanyLogo />
            <Wrench className="h-6 w-6 text-orange-300" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">TruckSlot · SAV MAN</p>
              <h1 className="text-lg font-bold sm:text-xl">Configuration des ressources atelier</h1>
            </div>
          </div>
          <Link href="/atelier/planning">
            <Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
              <ArrowLeft className="h-4 w-4" />
              Planning
            </Button>
          </Link>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <nav aria-label="Sections de configuration" className="sticky top-0 z-10 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#travees">Travées</a>
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#equipe">Équipe technique</a>
          <a className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100" href="#configuration">Atelier & notifications</a>
        </nav>
        <Suspense fallback={<div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">Chargement des ressources atelier…</div>}>
          <SettingsData />
        </Suspense>
      </main>
    </div>
  );
}

async function SettingsData() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  if (!hasAtelierManagementAccess(user.role)) redirect("/atelier/planning");
  const maintenant = new Date();
  const [travees, mecaniciens] = await Promise.all([
    prisma.travee.findMany({ orderBy: { nom: "asc" } }),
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

  return (
    <SettingsPanel
      travees={travees.map(({ id, nom, accepteAttele, estActive }) => ({ id, nom, accepteAttele, estActive }))}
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
    />
  );
}
