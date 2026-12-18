import { CompanyLogo } from "@/components/CompanyHeaderInfo";
import {
  ATELIER_ROLE_LABELS,
  hasAtelierManagementAccess,
  type AtelierRole,
} from "@/lib/auth/atelier-role";
import { LogoutButton } from "@/app/atelier/LogoutButton";
import { canConfigureSavWorkshop } from "@/modules/sav/services/permissions";
import { rolePanels } from "@/modules/sav/config/role-panels";
import { SavNavLinks, type SavNavItem } from "./SavNavLinks";

export function SavNavbar({ userName, userRole }: { userName: string; userRole: AtelierRole }) {
  const roleLabel = ATELIER_ROLE_LABELS[userRole];
  const items: SavNavItem[] = rolePanels(userRole)
    .map(({ href, label }) => ({ href, label }));

  if (hasAtelierManagementAccess(userRole) && userRole !== "DIRECTEUR_GENERAL") {
    items.push({ href: "/atelier/historique", label: "Historique" });
  }
  if (hasAtelierManagementAccess(userRole)) {
    items.push({ href: "/atelier/enquetes", label: "Enquêtes" });
  }
  if (canConfigureSavWorkshop(userRole)) {
    items.push({ href: "/atelier/parametres", label: "Paramètres" });
  }

  // Évite de répéter le rôle quand le nom du compte reprend simplement son libellé.
  const displayName = userName.trim().toLowerCase() === roleLabel.toLowerCase() ? null : userName;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-700 bg-[#101e31] text-white shadow-lg print:hidden">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 lg:flex-nowrap">
        <div className="flex h-10 shrink-0 items-center gap-2 font-bold text-blue-50">
          <CompanyLogo />
          <span className="whitespace-nowrap">TruckSlot SAV MAN</span>
        </div>

        <div className="order-3 w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
          <SavNavLinks items={items} />
        </div>

        <div className="ml-auto flex h-10 shrink-0 items-center gap-3">
          {displayName && (
            <span className="hidden max-w-40 truncate text-sm font-medium text-blue-100 sm:inline" title={displayName}>
              {displayName}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/20">
            {roleLabel}
          </span>
          <LogoutButton className="h-9 bg-red-600 text-white hover:bg-red-700 hover:text-white" />
        </div>
      </div>
    </header>
  );
}

