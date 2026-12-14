import { STATUTS_COULEURS, STATUTS_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function StatutBadge({
  statut,
  className,
}: {
  statut: string;
  className?: string;
}) {
  const colorClass =
    STATUTS_COULEURS[statut] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const label = STATUTS_LABELS[statut] ?? statut;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        colorClass,
        className
      )}
    >
      {label}
    </span>
  );
}
