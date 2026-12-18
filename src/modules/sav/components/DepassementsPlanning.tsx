"use client";

import type { AtelierPointageActif } from "../types";
import { libelleEmplacement } from "../services/emplacements";

export function DepassementsPlanning({ pointages, maintenant }: { pointages: AtelierPointageActif[]; maintenant: number }) {
  const depassements = pointages.filter((pointage) =>
    maintenant > new Date(pointage.entreeAt).getTime() + pointage.estimationCouranteMin * 60_000
  );
  if (!depassements.length) return null;

  return (
    <section role="status" aria-label="Dépassements d'estimation" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">
      <h2 className="font-bold">Dépassement d&apos;estimation en cours · {depassements.length}</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {depassements.map((pointage) => (
          <li key={pointage.id}>
            {pointage.rendezVous?.numeroTicket ?? "Sans dossier"} · {pointage.camion.immatriculation} · {libelleEmplacement(pointage.zone.type)} {pointage.zone.nom} :
            {" "}estimé {pointage.estimationCouranteMin} min, écoulé {Math.ceil((maintenant - new Date(pointage.entreeAt).getTime()) / 60_000)} min.
            {" "}Zone occupée tant que le pointage reste ouvert.
          </li>
        ))}
      </ul>
    </section>
  );
}
