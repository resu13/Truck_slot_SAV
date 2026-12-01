import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import AtelierDashboardPage from "../DashboardClient";

export default function PlanningPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 p-8 text-center text-slate-600">Chargement du planning…</div>}>
      <PlanningContent />
    </Suspense>
  );
}

async function PlanningContent() {
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  return <AtelierDashboardPage userName={user.nom} userRole={user.role} />;
}
