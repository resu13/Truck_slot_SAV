import type { AtelierPointageActif, AtelierRdv, AtelierReport } from "../types";

const STATUTS_DOSSIER_EN_COURS = new Set(["ARRIVE", "EN_COURS", "EN_COURS_ATELIER"]);
const STATUTS_DOSSIER_TERMINAL = new Set(["TERMINE_ATELIER", "PRET_RETRAIT", "CLOTURE", "ANNULE"]);

export function pointagesVisiblesSurDate(
  pointages: AtelierPointageActif[],
  reports: AtelierReport[],
  date: string,
  aujourdHui: string,
): AtelierPointageActif[] {
  if (!date || !aujourdHui || date < aujourdHui) return [];
  const lendemain = new Date(`${date}T00:00:00`);
  lendemain.setDate(lendemain.getDate() + 1);
  return pointages.filter((pointage) =>
    new Date(pointage.entreeAt) < lendemain &&
    (date === aujourdHui || reports.some((report) =>
      (pointage.rendezVousId !== null && report.rendezVousId === pointage.rendezVousId) ||
      report.pointageId === pointage.id ||
      (!pointage.rendezVousId && !report.rendezVousId && report.camionId === pointage.camionId)
    ))
  );
}

export function selectionnerDossiersEnCours(
  rdvs: AtelierRdv[],
  reports: AtelierReport[],
  pointages: AtelierPointageActif[],
): Set<string> {
  const dossiers = new Set<string>();
  for (const rdv of rdvs) {
    if (STATUTS_DOSSIER_EN_COURS.has(rdv.statut)) dossiers.add(`rdv:${rdv.id}`);
  }
  for (const report of reports) {
    if (report.rendezVous && STATUTS_DOSSIER_EN_COURS.has(report.rendezVous.statut)) {
      dossiers.add(`rdv:${report.rendezVous.id}`);
    }
  }
  for (const pointage of pointages) {
    if (pointage.rendezVousId) {
      if (pointage.rendezVous && !STATUTS_DOSSIER_TERMINAL.has(pointage.rendezVous.statut)) {
        dossiers.add(`rdv:${pointage.rendezVousId}`);
      }
    } else {
      dossiers.add(`camion:${pointage.camionId}`);
    }
  }
  return dossiers;
}
