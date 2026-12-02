import Link from "next/link";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";
import { Button } from "@/components/ui/button";
import {
  ATELIER_ROLE_LABELS,
  hasAtelierManagementAccess,
  type AtelierRole,
} from "@/lib/auth/atelier-role";
import { LogoutButton } from "./LogoutButton";

export function AtelierPageHeader({
  userName,
  userRole,
  title,
}: {
  userName: string;
  userRole: AtelierRole;
  title: string;
}) {
  return (
    <header className="bg-[#0F172A] px-4 py-4 text-white shadow-sm">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/atelier/planning" className="flex items-center gap-3">
            <CompanyLogo />
            <span className="font-bold">TruckSlot · SAV MAN</span>
          </Link>
          <span className="hidden border-l border-white/20 pl-3 text-sm text-slate-200 sm:inline">
            {title}
          </span>
        </div>
        <nav aria-label="Navigation atelier" className="flex flex-wrap items-center gap-2">
          <Link href="/atelier/planning"><Button size="sm" variant="secondary">Planning</Button></Link>
          <Link href="/atelier/historique"><Button size="sm" variant="secondary">Historique</Button></Link>
          {hasAtelierManagementAccess(userRole) && (
            <>
              <Link href="/atelier/enquetes"><Button size="sm" variant="secondary">Enquêtes</Button></Link>
              <Link href="/atelier/parametres"><Button size="sm" variant="secondary">Paramètres</Button></Link>
            </>
          )}
          <span className="hidden text-xs text-slate-300 md:inline">
            {userName} · {ATELIER_ROLE_LABELS[userRole]}
          </span>
          <LogoutButton />
        </nav>
      </div>
    </header>
  );
}
