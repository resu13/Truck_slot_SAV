import { gammeDepuisModele, type GammeMan } from "@/lib/man-authorized-reference";
import type { Prisma } from "@prisma/client";

export const passageDeriveSelect = {
  rendezVousId: true, camionId: true, dureeReelleMin: true,
  estimationCouranteMin: true, camion: { select: { modele: true } },
} satisfies Prisma.PointageZoneSelect;

export function debutHistorique30Jours(now: Date): Date {
  const debut = new Date(now);
  debut.setDate(debut.getDate() - 30);
  return debut;
}

type Passage = {
  rendezVousId: string | null;
  camionId: string;
  dureeReelleMin: number | null;
  estimationCouranteMin: number;
  camion: { modele: string };
};

export function dureeAvecDerive(base: number, mediane: number | null): number {
  return Math.max(1, Math.round(base + (mediane ?? 0)));
}

export function deriveParGamme(passages: Passage[]): Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>> {
  const groupes = new Map<GammeMan, Map<string, number>>();
  for (const passage of passages) {
    const gamme = gammeDepuisModele(passage.camion.modele);
    if (!gamme || !passage.rendezVousId || passage.dureeReelleMin === null) continue;
    const groupe = groupes.get(gamme) ?? new Map<string, number>();
    groupe.set(passage.rendezVousId, (groupe.get(passage.rendezVousId) ?? 0) + passage.dureeReelleMin - passage.estimationCouranteMin);
    groupes.set(gamme, groupe);
  }
  const result: Partial<Record<GammeMan, { dossiers: number; mediane: number | null }>> = {};
  for (const [gamme, groupe] of groupes) {
    const valeurs = [...groupe.values()].sort((a, b) => a - b);
    const milieu = Math.floor(valeurs.length / 2);
    result[gamme] = {
      dossiers: groupe.size,
      mediane: groupe.size < 3 ? null : valeurs.length % 2
        ? valeurs[milieu]
        : (valeurs[milieu - 1] + valeurs[milieu]) / 2,
    };
  }
  return result;
}
