import { ATELIER_HORAIRES } from "./constants";

export function getWorkshopHours(date: Date): { debut: number; fin: number } | null {
  const day = date.getDay();
  if (day === 0) return null;
  return day === 6 ? ATELIER_HORAIRES.samedi : ATELIER_HORAIRES.semaine;
}

export function nextWorkshopDay(date: Date): { debut: Date; fin: Date } {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  do {
    next.setDate(next.getDate() + 1);
  } while (!getWorkshopHours(next));
  const hours = getWorkshopHours(next)!;
  const debut = new Date(next);
  const fin = new Date(next);
  debut.setHours(hours.debut, 0, 0, 0);
  fin.setHours(hours.fin, 0, 0, 0);
  return { debut, fin };
}
