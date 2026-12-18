import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { canAccessSavSection } from "@/modules/sav/services/permissions";
import { roleActions } from "@/modules/sav/config/role-panels";
import { SavAccessNotice } from "@/modules/sav/components/SavAccessNotice";
import { SavPageShell } from "@/modules/sav/components/SavPageShell";
import AtelierDashboardPage from "@/modules/sav/components/RdvDashboardClient";

export default function SavRdvPage() {
  return <Suspense fallback={<div className="p-8 text-center text-slate-600">Chargement des rendez-vous…</div>}><RdvContent /></Suspense>;
}

async function RdvContent() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  const actions = roleActions(user.role);

  return (
    <SavPageShell title="Planning RDV" subtitle="Rendez-vous SAV MAN, arrivées, affectations et restitution prévue.">
      {canAccessSavSection(user.role, "rdv")
        ? <AtelierDashboardPage
            canManage={actions.manageAppointments}
            canMarkArrival={actions.receiveAppointments}
            canCreateEmergency={actions.createEmergency}
            showHistoryShortcut={user.role === "DIRECTEUR_GENERAL"}
            canViewPointage={actions.viewPointage}
            canEstimate={actions.estimate}
          />
        : <SavAccessNotice allowedRoles="Réceptionnaire, Chef d’atelier, Directeur SAV, Directeur général" />}
    </SavPageShell>
  );
}
