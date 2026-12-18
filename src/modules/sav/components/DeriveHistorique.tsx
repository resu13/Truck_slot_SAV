import { GAMMES_MAN, type GammeMan } from "@/lib/man-authorized-reference";

export type DeriveHistoriqueData = Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>>;

export function DeriveHistorique({ data }: { data: DeriveHistoriqueData | undefined }) {
  return <section className="rounded-lg border border-slate-700 bg-slate-800 p-3">
    <h3 className="text-sm font-bold">Dérive historique · 30 jours</h3>
    {!data ? <p className="mt-2 text-xs text-slate-300">Chargement…</p> : <ul className="mt-2 space-y-1 text-xs text-slate-200">
      {GAMMES_MAN.map((gamme) => {
        const item = data[gamme];
        return <li key={gamme}>{gamme} : {item?.mediane != null ? `${item.mediane > 0 ? "+" : ""}${item.mediane} min · ${item.dossiers} dossiers` : "Données insuffisantes"}</li>;
      })}
    </ul>}
    <p className="mt-2 text-xs text-slate-400">Médiane réel − estimé, au moins trois dossiers par gamme.</p>
  </section>;
}
