import type { ReactNode } from "react";

export function SavPageShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-5 px-4 py-6">
      <header className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">TruckSlot / SAV / Atelier</p>
        <h1 className="mt-1 text-2xl font-black text-[#1e3a5f]">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </header>
      <div className="space-y-5">{children}</div>
    </main>
  );
}
