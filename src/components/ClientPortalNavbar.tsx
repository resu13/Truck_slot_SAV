"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";

const links = [
  { href: "/reservation", label: "Réserver un RDV" },
  { href: "/suivi", label: "Suivre mon dossier" },
] as const;

export function ClientPortalNavbar() {
  return (
    <Suspense fallback={<NavbarContent pathname={null} />}>
      <NavbarWithPathname />
    </Suspense>
  );
}

function NavbarWithPathname() {
  const pathname = usePathname();
  return <NavbarContent pathname={pathname} />;
}

function NavbarContent({ pathname }: { pathname: string | null }) {
  return (
    <header className="relative z-20 border-b border-blue-950/20 bg-[#1e3a5f] text-white shadow-sm print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:py-4">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <CompanyLogo />
          <span className="text-base font-extrabold tracking-tight sm:text-lg">
            TruckSlot SAV MAN
          </span>
        </Link>

        <nav
          aria-label="Navigation espace client"
          className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-2 sm:w-auto"
        >
          {links.map(({ href, label }) => {
            const isActive =
              pathname === href ||
              Boolean(pathname?.startsWith(`${href}/`)) ||
              (href === "/suivi" && Boolean(pathname?.startsWith("/rdv/")));

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-10 items-center justify-center rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-white bg-white text-[#1e3a5f]"
                    : "border-white/30 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <span className="ml-auto inline-flex shrink-0 items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-xs font-semibold text-white sm:order-3 sm:ml-0 sm:text-sm">
          <UserRound aria-hidden="true" className="h-4 w-4" />
          Espace Client
        </span>
      </div>
    </header>
  );
}
