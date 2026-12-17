"use client";

import { useRouter } from "next/navigation";
import { FicheIntervention } from "@/modules/sav/components/FicheIntervention";
import type { AtelierMecanicien, AtelierRdv, AtelierTravee } from "@/modules/sav/types";

export function HistoriqueDossier({
  rdv, travees, mecaniciens, rdvs, canManage, canMarkArrival,
}: {
  rdv: AtelierRdv;
  travees: AtelierTravee[];
  mecaniciens: AtelierMecanicien[];
  rdvs: Pick<AtelierRdv, "id" | "mecanicienId" | "statut" | "dateDebut" | "dateFin">[];
  canManage: boolean;
  canMarkArrival: boolean;
}) {
  const router = useRouter();

  return (
    <FicheIntervention
      rdv={rdv}
      open
      travees={travees}
      mecaniciens={mecaniciens}
      rdvs={rdvs}
      canManage={canManage}
      canMarkArrival={canMarkArrival}
      onOpenChange={(open) => { if (!open) router.push("/atelier/historique"); }}
      onStatutUpdated={() => router.refresh()}
      onAffectationUpdated={() => router.refresh()}
    />
  );
}
