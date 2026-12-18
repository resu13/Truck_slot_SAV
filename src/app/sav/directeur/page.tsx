import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { canAccessSavSection } from "@/modules/sav/services/permissions";
import { roleActions } from "@/modules/sav/config/role-panels";
import { SavAccessNotice } from "@/modules/sav/components/SavAccessNotice";
import { SavPageShell } from "@/modules/sav/components/SavPageShell";
import PilotageClient from "@/modules/sav/components/PilotageClient";

export default function SavDirectorPage() {
  return <Suspense fallback={<div className="p-8 text-center text-slate-600">Chargement du cockpit directeur…</div>}><DirectorContent /></Suspense>;
}

async function DirectorContent() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");

  return (
    <SavPageShell title="Cockpit Directeur" subtitle="Suivi temps réel des zones, alertes de dépassement et régularisations auditées.">
      {canAccessSavSection(user.role, "directeur")
        ? <PilotageClient userRole={user.role} canRegulate={roleActions(user.role).regulate} />
        : <SavAccessNotice allowedRoles="Chef d’atelier, Directeur SAV, Directeur général (lecture seule)" />}
    </SavPageShell>
  );
}
