import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { canAccessSavSection, canEditSavPointages, canEstimateSavPointages, canRegulateSavPointages, canConfigureSavWorkshop } from "@/modules/sav/services/permissions";
import { SavAccessNotice } from "@/modules/sav/components/SavAccessNotice";
import { SavPageShell } from "@/modules/sav/components/SavPageShell";
import PointageClient from "@/modules/sav/components/PointageClient";

export default function SavPointagePage() {
  return <Suspense fallback={<div className="p-8 text-center text-slate-600">Chargement du pointage…</div>}><PointageContent /></Suspense>;
}

async function PointageContent() {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");

  return (
    <SavPageShell title="Pointage atelier" subtitle="Pointage déclaratif par zone, estimation atelier et durée réelle.">
      {canAccessSavSection(user.role, "pointage")
        ? <PointageClient
            userRole={user.role}
            canEdit={canEditSavPointages(user.role)}
            canEstimate={canEstimateSavPointages(user.role)}
            canRegulate={canRegulateSavPointages(user.role)}
            canConfigure={canConfigureSavWorkshop(user.role)}
          />
        : <SavAccessNotice allowedRoles="Chef d’atelier, Directeur SAV, Directeur général (lecture seule)" />}
    </SavPageShell>
  );
}
