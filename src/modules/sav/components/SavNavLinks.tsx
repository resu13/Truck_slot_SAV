"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SavNavItem {
  href: string;
  label: string;
}

function isActive(pathname: string | null, href: string): boolean {
  return pathname === href || Boolean(pathname?.startsWith(`${href}/`));
}

export function SavNavLinks({ items }: { items: SavNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigation SAV"
      className="-mx-1 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-md border-2 border-transparent bg-blue-900 px-3 text-base font-bold text-white shadow-sm"
                : "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-md border-2 border-transparent px-3 text-sm font-medium text-blue-200 transition-colors hover:bg-white/10 hover:text-white"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
