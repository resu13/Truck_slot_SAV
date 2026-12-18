import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { canAccessSavSection } from "@/modules/sav/services/permissions";
import { SavAccessNotice } from "@/modules/sav/components/SavAccessNotice";
import { SavPageShell } from "@/modules/sav/components/SavPageShell";
import DgDashboard from "@/modules/sav/components/DgDashboard";

export default function SavDgPage() {
  return <Suspense fallback={<div className="p-8 text-center text-slate-600">Chargement du tableau de bord…</div>}><DgContent /></Suspense>;
}

async function DgContent() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");

  return (
    <SavPageShell title="Pilotage DG" subtitle="Indicateurs consolidés des temps, de l’attente et de l’occupation de l’atelier.">
      {canAccessSavSection(user.role, "dg")
        ? <DgDashboard userRole={user.role} />
        : <SavAccessNotice allowedRoles="Directeur général, Directeur SAV" />}
    </SavPageShell>
  );
}
