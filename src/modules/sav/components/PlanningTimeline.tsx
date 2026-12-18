"use client";

import { useEffect, useState } from "react";
import { STATUTS_COULEURS, STATUTS_LABELS, TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import { getWorkshopHours } from "@/lib/workshop-hours";
import type { AtelierRdv, AtelierReport, AtelierTravee, AtelierZone, AtelierPointageActif } from "../types";

function getLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getContractLabel(type: string): string {
  switch (type) {
    case "GARANTIE_CONSTRUCTEUR": return "Garantie constructeur";
    case "CONTRAT_SERVICECARE": return "ServiceCare";
    default: return "Hors garantie";
  }
}

export function PlanningTimeline({
  travees,
  zones,
  rdvs,
  reports,
  pointagesActifs,
  maintenant,
  selectedDate,
  onSelectRdv,
}: {
  travees: AtelierTravee[];
  zones: AtelierZone[];
  rdvs: AtelierRdv[];
  reports: AtelierReport[];
  pointagesActifs: AtelierPointageActif[];
  maintenant: number;
  selectedDate: string;
  onSelectRdv: (rdv: AtelierRdv) => void;
}) {
  const [nowPct, setNowPct] = useState<number | null>(null);
  const horaires = getWorkshopHours(selectedDate ? new Date(`${selectedDate}T12:00:00`) : new Date());
  const debutMin = (horaires?.debut ?? 0) * 60;
  const totalMin = horaires ? (horaires.fin - horaires.debut) * 60 : 0;
  const hours = Array.from({ length: totalMin / 60 }, (_, index) => index + (horaires?.debut ?? 0));

  useEffect(() => {
    const updateLine = () => {
      const now = new Date();
      if (selectedDate !== getLocalDate(now) || totalMin === 0) {
        setNowPct(null);
        return;
      }
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const pct = ((nowMin - debutMin) / totalMin) * 100;
      setNowPct(pct >= 0 && pct <= 100 ? pct : null);
    };

    updateLine();
    const timer = setInterval(updateLine, 60000);
    return () => clearInterval(timer);
  }, [selectedDate, totalMin]);

  const rdvsSansTravee = rdvs.filter((rdv) => !rdv.traveeId);
  const reportsSansAffectation = reports.filter((report) => report.statut === "A_PLANIFIER");
  const zoneIds = new Set(zones.map((zone) => zone.id));
  const autresZones = reports.filter((report) => report.statut === "RESERVE" && !report.traveeId && report.zone && !zoneIds.has(report.zone.id));

  if (totalMin === 0) {
    return (
      <div id="postes-travees" className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-600">
        L&apos;atelier est fermé le dimanche.
      </div>
    );
  }

  return (
    <div id="postes-travees" className="space-y-4 scroll-mt-24">
      <div className="overflow-x-auto rounded-xl border border-slate-700 bg-slate-900 shadow-sm">
        <div className="min-w-[880px]">
          <div className="grid grid-cols-[200px_1fr] border-b border-slate-700 bg-slate-800">
            <div className="border-r border-slate-700 p-3 text-xs font-bold uppercase tracking-wider text-slate-200">
              Emplacement atelier
            </div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
              {hours.map((hour) => (
                <div key={hour} className="border-r border-slate-700 p-3 text-xs font-semibold text-slate-300 last:border-r-0">
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>
          </div>

          <div className="relative divide-y divide-slate-700">
            {travees.map((travee) => {
              const rdvsTravee = rdvs.filter((rdv) => rdv.traveeId === travee.id);
              return (
                <div key={travee.id} className="grid min-h-[112px] grid-cols-[200px_1fr]">
                  <div className="flex flex-col justify-center border-r border-slate-700 bg-slate-800/60 p-3">
                    <span className="text-sm font-bold text-slate-100">{travee.nom}</span>
                    <span className="text-xs text-slate-300">{travee.type === "FOSSE" ? "Fosse" : "Au sol"}</span>
                    <span className={`mt-1 w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold ${travee.accepteAttele ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"}`}>
                      {travee.accepteAttele ? "Ensemble attelé accepté" : "Tracteur seul"}
                    </span>
                  </div>
                  <div className="relative bg-slate-900">
                    <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
                      {hours.map((hour) => <div key={hour} className="h-full border-r border-slate-800 last:border-r-0" />)}
                    </div>
                    {pointagesActifs.filter((pointage) =>
                      pointage.zone.traveeId === travee.id &&
                      maintenant > new Date(pointage.entreeAt).getTime() + pointage.estimationCouranteMin * 60_000
                    ).map((pointage) => {
                      const entree = new Date(pointage.entreeAt);
                      const startMin = getLocalDate(entree) === selectedDate ? entree.getHours() * 60 + entree.getMinutes() : debutMin;
                      const left = Math.min(100, Math.max(0, ((startMin - debutMin) / totalMin) * 100));
                      return <div key={pointage.id} aria-label={`Occupation prolongée : ${pointage.camion.immatriculation}`}
                        className="pointer-events-none absolute inset-y-0 bg-red-100/70" style={{ left: `${left}%`, right: 0 }} />;
                    })}
                    {nowPct !== null && (
                      <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-red-500" style={{ left: `${nowPct}%` }} />
                    )}
                    {rdvsTravee.map((rdv) => {
                      const start = new Date(rdv.dateDebut);
                      const end = new Date(rdv.dateFin);
                      const startMin = start.getHours() * 60 + start.getMinutes();
                      const endMin = end.getHours() * 60 + end.getMinutes();
                      const leftPct = Math.max(0, ((startMin - debutMin) / totalMin) * 100);
                      const widthPct = Math.max(5, Math.min(100 - leftPct, ((endMin - startMin) / totalMin) * 100));
                      const colors = rdv.statut === "ANNULE"
                        ? "border-slate-300 bg-slate-100 text-slate-600"
                        : STATUTS_COULEURS[rdv.statut] ?? "border-blue-200 bg-blue-100 text-blue-800";
                      return (
                        <button
                          key={rdv.id}
                          type="button"
                          onClick={() => onSelectRdv(rdv)}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-2 bottom-2 z-10 overflow-hidden rounded-lg border px-2.5 py-1.5 text-left shadow-sm transition hover:shadow-md ${colors}`}
                          aria-label={`Dossier ${rdv.numeroTicket}, ${rdv.camion.immatriculation}, ${rdv.statut}`}
                        >
                          <div className="truncate font-mono text-[10px] font-bold">{rdv.numeroTicket}</div>
                          <div className="truncate text-xs font-extrabold">{rdv.camion.immatriculation} · {rdv.camion.marque} {rdv.camion.modele}</div>
                          <div className="truncate text-[10px]">
                            {start.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}–{end.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · {TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{rdv.configurationArrivee}</span>
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{getContractLabel(rdv.client.typeContrat)}</span>
                            <span className="rounded bg-white/70 px-1 text-[9px] font-semibold">{STATUTS_LABELS[rdv.statut] ?? rdv.statut}</span>
                          </div>
                          <div className="truncate text-[10px] opacity-90">
                            {rdv.mecanicien?.nom ?? "À affecter"}
                          </div>
                        </button>
                      );
                    })}
                    {reports.filter((report) => report.statut === "RESERVE" && report.traveeId === travee.id).map((report) => (
                      <ReportCard key={report.id} report={report} onSelectRdv={onSelectRdv} />
                    ))}
                    {pointagesActifs.filter((pointage) =>
                      pointage.zone.traveeId === travee.id &&
                      !rdvsTravee.some((rdv) => rdv.id === pointage.rendezVousId) &&
                      !reports.some((report) => report.statut === "RESERVE" && report.traveeId === travee.id &&
                        (report.pointageId === pointage.id || (pointage.rendezVousId && report.rendezVousId === pointage.rendezVousId)))
                    ).map((pointage) => <PointageCard key={pointage.id} pointage={pointage} maintenant={maintenant} selectedDate={selectedDate} debutMin={debutMin} totalMin={totalMin} />)}
                  </div>
                </div>
              );
            })}
            {zones.map((zone) => {
              const reportsZone = reports.filter((report) => report.statut === "RESERVE" && !report.traveeId && report.zone?.id === zone.id);
              const pointagesZone = pointagesActifs.filter((pointage) =>
                pointage.zone.id === zone.id && !reportsZone.some((report) => report.pointageId === pointage.id));
              return (
                <div key={zone.id} className="grid min-h-[112px] grid-cols-[200px_1fr]">
                  <div className="flex flex-col justify-center border-r border-slate-700 bg-slate-800/60 p-3">
                    <span className="text-sm font-bold text-slate-100">{zone.nom}</span>
                    <span className="mt-1 w-fit rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {zone.type === "FOSSE" ? "Fosse" : "Au sol"}
                    </span>
                  </div>
                  <div className="relative bg-slate-900">
                    <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
                      {hours.map((hour) => <div key={hour} className="h-full border-r border-slate-800 last:border-r-0" />)}
                    </div>
                    {nowPct !== null && (
                      <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-red-500" style={{ left: `${nowPct}%` }} />
                    )}
                    {pointagesZone.map((pointage) => <PointageCard key={pointage.id} pointage={pointage} maintenant={maintenant} selectedDate={selectedDate} debutMin={debutMin} totalMin={totalMin} />)}
                    {reportsZone.map((report) => (
                      <ReportCard key={report.id} report={report} onSelectRdv={onSelectRdv} />
                    ))}
                  </div>
                </div>
              );
            })}
            {autresZones.map((report) => (
              <div key={report.id} className="grid min-h-[112px] grid-cols-[200px_1fr]">
                <div className="flex flex-col justify-center border-r border-slate-700 bg-slate-800/60 p-3">
                  <span className="text-sm font-bold text-slate-100">{report.zone?.nom}</span>
                  <span className="text-xs text-slate-300">{report.zone?.type}</span>
                </div>
                <div className="relative bg-slate-900"><ReportCard report={report} onSelectRdv={onSelectRdv} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {rdvsSansTravee.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-2 text-sm font-bold text-amber-900">
            Dossiers sans emplacement affecté ({rdvsSansTravee.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {rdvsSansTravee.map((rdv) => (
              <button
                key={rdv.id}
                type="button"
                onClick={() => onSelectRdv(rdv)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-amber-100"
              >
                {rdv.numeroTicket} · {rdv.camion.immatriculation} · À affecter
              </button>
            ))}
          </div>
        </div>
      )}
      {reportsSansAffectation.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-2 text-sm font-bold text-amber-900">Suites à planifier ({reportsSansAffectation.length})</h2>
          <div className="flex flex-wrap gap-2">
            {reportsSansAffectation.map((report) => (
              <button key={report.id} type="button" disabled={!report.rendezVous}
                onClick={() => { if (report.rendezVous) onSelectRdv(report.rendezVous); }}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800">
                {report.rendezVous?.numeroTicket ?? "Pointage sans dossier"} · {report.camion.immatriculation} · {report.motif} · À planifier
                {report.rendezVous?.mecanicien?.nom && (
                  <> · Technicien initial : {report.rendezVous.mecanicien.nom} (non réservé)</>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PointageCard({ pointage, maintenant, selectedDate, debutMin, totalMin }: {
  pointage: AtelierPointageActif; maintenant: number; selectedDate: string; debutMin: number; totalMin: number;
}) {
  const entree = new Date(pointage.entreeAt);
  const finPrevue = entree.getTime() + pointage.estimationCouranteMin * 60_000;
  const fin = new Date(Math.max(finPrevue, maintenant));
  const startMin = getLocalDate(entree) === selectedDate ? entree.getHours() * 60 + entree.getMinutes() : debutMin;
  const endMin = getLocalDate(fin) === selectedDate ? fin.getHours() * 60 + fin.getMinutes() : debutMin + totalMin;
  const leftPct = Math.min(100, Math.max(0, ((startMin - debutMin) / totalMin) * 100));
  const widthPct = Math.max(0, Math.min(100 - leftPct, Math.max(5, ((endMin - startMin) / totalMin) * 100)));
  const depasse = maintenant > finPrevue;
  return <div style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
    className={`absolute bottom-2 top-2 z-10 overflow-hidden rounded-lg border px-2.5 py-1.5 shadow-sm ${depasse ? "border-red-300 bg-red-100 text-red-900" : "border-emerald-300 bg-emerald-100 text-emerald-900"}`}>
    <div className="truncate font-mono text-[10px] font-bold">{pointage.rendezVous?.numeroTicket ?? "Pointage sans dossier"} · En cours</div>
    <div className="truncate text-xs font-extrabold">{pointage.camion.immatriculation}</div>
    <div className="truncate text-[10px]">{depasse ? "Estimation dépassée" : `Estimation ${pointage.estimationCouranteMin} min`}</div>
  </div>;
}

function ReportCard({ report, onSelectRdv }: { report: AtelierReport; onSelectRdv: (rdv: AtelierRdv) => void }) {
  const debut = new Date(report.dateDebut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const fin = new Date(report.dateFin).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return (
    <button type="button" disabled={!report.rendezVous} onClick={() => { if (report.rendezVous) onSelectRdv(report.rendezVous); }}
      className="absolute inset-2 z-10 overflow-hidden rounded-lg border border-violet-300 bg-violet-100 px-2.5 py-1.5 text-left text-violet-900 shadow-sm">
      <div className="truncate text-[10px] font-bold">{report.rendezVous?.numeroTicket ?? "Pointage sans dossier"} · Suite intervention</div>
      <div className="truncate text-xs font-extrabold">{report.camion.immatriculation} · {report.camion.marque} {report.camion.modele}</div>
      <div className="truncate text-[10px]">{debut}–{fin} · {report.motif}</div>
      <div className="truncate text-[10px]">{report.mecanicien?.nom} · {report.camion.client.raisonSociale}</div>
    </button>
  );
}
