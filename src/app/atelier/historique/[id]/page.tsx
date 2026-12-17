import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";
import { prisma } from "@/lib/prisma";
import { canManageSavAppointments, canReceiveSavAppointments } from "@/modules/sav/services/permissions";
import { rdvSelect } from "@/modules/sav/services/rdv-select";
import { AtelierPageHeader } from "../../AtelierPageHeader";
import { HistoriqueDossier } from "./HistoriqueDossier";

export default function HistoriqueDossierPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-600">Chargement du dossier…</div>}>
      <DossierContent params={params} />
    </Suspense>
  );
}

async function DossierContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  if (!hasAtelierManagementAccess(user.role)) redirect("/sav/rdv");

  const { id } = await params;
  const rdv = await prisma.rendezVous.findUnique({ where: { id }, select: rdvSelect });
  if (!rdv) notFound();

  const canManage = canManageSavAppointments(user.role);
  const [travees, mecaniciens, rdvs] = canManage ? await Promise.all([
    prisma.travee.findMany({
      where: { estActive: true },
      orderBy: { nom: "asc" },
      select: { id: true, nom: true, accepteAttele: true, estActive: true },
    }),
    prisma.mecanicien.findMany({
      where: { estActif: true, estDisponible: true },
      orderBy: { nom: "asc" },
      select: {
        id: true, nom: true, specialite: true, estActif: true, estDisponible: true,
        indisponibilites: {
          where: { dateDebut: { lt: rdv.dateFin }, dateFin: { gt: rdv.dateDebut } },
          select: { dateDebut: true, dateFin: true },
        },
      },
    }),
    prisma.rendezVous.findMany({
      where: { dateDebut: { lt: rdv.dateFin }, dateFin: { gt: rdv.dateDebut } },
      select: { id: true, mecanicienId: true, statut: true, dateDebut: true, dateFin: true },
    }),
  ]) : [[], [], []];

  const { tokenAnnulation, ...dossier } = rdv;
  return (
    <div className="min-h-screen bg-slate-50">
      <AtelierPageHeader userName={user.nom} userRole={user.role} title="Dossier atelier" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Link href="/atelier/historique" className="font-semibold text-blue-800 underline">
          Retour à l&apos;historique
        </Link>
        <HistoriqueDossier
          rdv={{
            ...dossier,
            ...(canManage ? { tokenAnnulation } : {}),
            dateDebut: rdv.dateDebut.toISOString(),
            dateFin: rdv.dateFin.toISOString(),
          }}
          travees={travees}
          mecaniciens={mecaniciens.map((mecanicien) => ({
            ...mecanicien,
            indisponibilites: mecanicien.indisponibilites.map((absence) => ({
              dateDebut: absence.dateDebut.toISOString(),
              dateFin: absence.dateFin.toISOString(),
            })),
          }))}
          rdvs={rdvs.map((item) => ({
            ...item,
            dateDebut: item.dateDebut.toISOString(),
            dateFin: item.dateFin.toISOString(),
          }))}
          canManage={canManage}
          canMarkArrival={canReceiveSavAppointments(user.role)}
        />
      </main>
    </div>
  );
}
