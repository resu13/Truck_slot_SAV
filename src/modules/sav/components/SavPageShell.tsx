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
    <main className="mx-auto w-full max-w-[1800px] space-y-5 px-4 py-6">
      <header className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-4 shadow-sm print:border-slate-300 print:bg-white">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-400 print:text-slate-600">SAV MAN / Atelier</p>
        <h1 className="mt-1 text-2xl font-black text-white print:text-black">{title}</h1>
        <p className="mt-1 text-sm text-slate-300 print:text-slate-700">{subtitle}</p>
      </header>
      <div className="space-y-5 rounded-xl bg-slate-100 p-3 sm:p-4 print:bg-white">{children}</div>
    </main>
  );
}
