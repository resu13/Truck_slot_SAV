import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { SavNavbar } from "@/modules/sav/components/SavNavbar";

export default function SavLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-100 p-8 text-center text-slate-600">Chargement du module SAV…</div>}>
      <SavLayoutContent>{children}</SavLayoutContent>
    </Suspense>
  );
}

async function SavLayoutContent({ children }: { children: ReactNode }) {
  await connection();
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");

  return (
    <div className="min-h-screen bg-slate-100">
      <SavNavbar userName={user.nom} userRole={user.role} />
      {children}
    </div>
  );
}
