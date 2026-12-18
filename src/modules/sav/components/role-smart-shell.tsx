import type { ReactNode } from "react";
import type { AtelierRole } from "@/lib/auth/atelier-role";
import { roleActions } from "../config/role-panels";
import { SavNavbar } from "./SavNavbar";
import { PlanningDateLabel, PlanningDateProvider } from "./PlanningDate";

export function RoleSmartShell({ userName, userRole, children }: {
  userName: string;
  userRole: AtelierRole;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-950 print:bg-white">
      <SavNavbar userName={userName} userRole={userRole} />
      <PlanningDateProvider>
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-2 px-4 pt-3 text-xs text-slate-300 print:hidden">
        <span>Atelier &gt; Planning &amp; Pointage Intelligent</span>
        <PlanningDateLabel />
        <span className="rounded-full border border-cyan-700/60 bg-cyan-950 px-3 py-1 font-semibold text-cyan-100">
          Moteur d&apos;allocation : 100 % Déterministe · PostgreSQL
        </span>
        {roleActions(userRole).readOnly && (
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-900">
            Mode lecture seule
          </span>
        )}
      </div>
      {children}
      </PlanningDateProvider>
    </div>
  );
}
