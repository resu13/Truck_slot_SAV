"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, Clock3, Plus, Settings2, Trash2, Users, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  createIndisponibilite,
  deleteIndisponibilite,
  saveMecanicien,
  saveTravee,
  saveZone,
  saveSeuilVerification,
  type SettingsActionResult,
} from "./actions";

type TraveeItem = { id: string; nom: string; accepteAttele: boolean; estActive: boolean };
type ZoneItem = { id: string; nom: string; type: "POSTE" | "FOSSE"; active: boolean };
type AbsenceItem = { id: string; dateDebut: string; dateFin: string; motif: string };
type MecanicienItem = {
  id: string;
  nom: string;
  specialite: "POLYVALENT" | "MECANIQUE_LOURDE" | "DIAGNOSTIC_MAN_CATS" | "HYDRAULIQUE_CARROSSERIE";
  estActif: boolean;
  indisponibilites: AbsenceItem[];
};
type Feedback = { ok: boolean; text: string };
type SettingsAction = (data: FormData) => Promise<SettingsActionResult>;

const SPECIALITES = [
  ["POLYVALENT", "Polyvalent"],
  ["MECANIQUE_LOURDE", "Mécanique lourde"],
  ["DIAGNOSTIC_MAN_CATS", "Diagnostic MAN CATS"],
  ["HYDRAULIQUE_CARROSSERIE", "Hydraulique / carrosserie"],
] as const;

const SPECIALITE_LABELS: Record<MecanicienItem["specialite"], string> = {
  POLYVALENT: "Polyvalent",
  MECANIQUE_LOURDE: "Mécanique lourde",
  DIAGNOSTIC_MAN_CATS: "Diagnostic MAN CATS",
  HYDRAULIQUE_CARROSSERIE: "Hydraulique / carrosserie",
};

function FeedbackMessage({ feedback }: { feedback?: Feedback }) {
  if (!feedback) return null;
  return (
    <p role={feedback.ok ? "status" : "alert"} className={`mt-2 text-sm ${feedback.ok ? "text-emerald-700" : "text-red-700"}`}>
      {feedback.text}
    </p>
  );
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function SettingsPanel({
  travees,
  zones,
  mecaniciens,
  atelierNom,
  atelierAdresse,
  notificationsMode,
  horaires,
  durees,
  seuilVerificationHeures,
}: {
  seuilVerificationHeures: number;
  travees: TraveeItem[];
  zones: ZoneItem[];
  mecaniciens: MecanicienItem[];
  atelierNom: string;
  atelierAdresse: string;
  notificationsMode: "mock" | "live";
  horaires: { semaine: { debut: number; fin: number }; samedi: { debut: number; fin: number } };
  durees: { DIAGNOSTIC: number; REVISION: number; PANNE_MECANIQUE: number; URGENCE: number };
}) {
  const router = useRouter();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});

  async function run(key: string, action: SettingsAction, data: FormData): Promise<SettingsActionResult> {
    setPendingKey(key);
    setFeedback((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    try {
      const result = await action(data);
      setFeedback((previous) => ({
        ...previous,
        [key]: result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error },
      }));
      if (result.ok) router.refresh();
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur inattendue lors de l'enregistrement.";
      setFeedback((previous) => ({ ...previous, [key]: { ok: false, text: message } }));
      return { ok: false, error: message };
    } finally {
      setPendingKey(null);
    }
  }

  function submit(key: string, action: SettingsAction) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      void run(key, action, new FormData(form)).then((result) => {
        if (result.ok && !new FormData(form).get("id")) form.reset();
      });
    };
  }

  function submitAbsence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const start = new Date(String(data.get("dateDebut") ?? ""));
    const end = new Date(String(data.get("dateFin") ?? ""));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setFeedback((previous) => ({ ...previous, absence: { ok: false, text: "Renseignez une date de début et de fin valides." } }));
      return;
    }
    data.set("dateDebut", start.toISOString());
    data.set("dateFin", end.toISOString());
    void run("absence", createIndisponibilite, data).then((result) => {
      if (result.ok) form.reset();
    });
  }

  const busy = pendingKey !== null;

  return (
    <div className="space-y-6">
      <section id="emplacements" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-[#1e3a5f]"><Wrench className="h-5 w-5" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Emplacements de l&apos;atelier · travées, postes et fosses</h2>
            <p className="mt-1 text-sm text-slate-500">Les travées actives et compatibles sont proposées par le moteur de réservation ; les postes et fosses sont proposés au pointage.</p>
          </div>
        </div>
        <h3 className="mb-3 font-semibold text-slate-800">Travées</h3>

        <form onSubmit={submit("new-travee", saveTravee)} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[minmax(180px,1fr)_auto_auto_auto] md:items-end">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Nouvelle travée
            <Input name="nom" required minLength={2} maxLength={100} placeholder="Ex. Travée 1 - Fosse poids lourds" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input name="accepteAttele" type="checkbox" className="h-4 w-4 accent-[#1e3a5f]" />
            Accepte les ensembles attelés
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input name="estActive" type="checkbox" defaultChecked className="h-4 w-4 accent-[#1e3a5f]" />
            Active
          </label>
          <Button type="submit" disabled={busy}><Plus className="h-4 w-4" />Ajouter</Button>
          <div className="md:col-span-4"><FeedbackMessage feedback={feedback["new-travee"]} /></div>
        </form>

        <div className="space-y-3">
          {travees.map((travee) => {
            const key = `travee-${travee.id}`;
            return (
              <form key={travee.id} onSubmit={submit(key, saveTravee)} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[minmax(180px,1fr)_auto_auto_auto] md:items-end">
                <input type="hidden" name="id" value={travee.id} />
                <label className="space-y-1 text-sm font-medium text-slate-700">
                  Nom de la travée
                  <Input name="nom" required minLength={2} maxLength={100} defaultValue={travee.nom} />
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                  <input name="accepteAttele" type="checkbox" defaultChecked={travee.accepteAttele} className="h-4 w-4 accent-[#1e3a5f]" />
                  Ensembles attelés
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                  <input name="estActive" type="checkbox" defaultChecked={travee.estActive} className="h-4 w-4 accent-[#1e3a5f]" />
                  Active
                </label>
                <Button type="submit" variant="outline" disabled={busy}>Enregistrer</Button>
                <div className="md:col-span-4"><FeedbackMessage feedback={feedback[key]} /></div>
              </form>
            );
          })}
          {travees.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">Aucune travée configurée.</p>}
        </div>

        <h3 className="mb-3 mt-8 font-semibold text-slate-800">Postes et fosses</h3>
        <form onSubmit={submit("new-zone", saveZone)} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[auto_minmax(180px,1fr)_auto_auto] md:items-end">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Type
            <Select name="type" defaultValue="POSTE">
              <option value="POSTE">Poste</option>
              <option value="FOSSE">Fosse</option>
            </Select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Nouvel emplacement
            <Input name="nom" required maxLength={80} placeholder="Ex. Poste diagnostic 1" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input name="active" type="checkbox" defaultChecked className="h-4 w-4 accent-[#1e3a5f]" />
            Actif
          </label>
          <Button type="submit" disabled={busy}><Plus className="h-4 w-4" />Ajouter</Button>
          <div className="md:col-span-4"><FeedbackMessage feedback={feedback["new-zone"]} /></div>
        </form>
        <div className="space-y-3">
          {zones.map((zone) => {
            const key = `zone-${zone.id}`;
            return (
              <form key={zone.id} onSubmit={submit(key, saveZone)} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-[auto_minmax(180px,1fr)_auto_auto] md:items-end">
                <input type="hidden" name="id" value={zone.id} />
                <input type="hidden" name="type" value={zone.type} />
                <p className="pb-2 text-sm font-semibold text-slate-700">{zone.type === "FOSSE" ? "Fosse" : "Poste"}</p>
                <label className="space-y-1 text-sm font-medium text-slate-700">
                  Nom
                  <Input name="nom" required maxLength={80} defaultValue={zone.nom} />
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                  <input name="active" type="checkbox" defaultChecked={zone.active} className="h-4 w-4 accent-[#1e3a5f]" />
                  Actif
                </label>
                <Button type="submit" variant="outline" disabled={busy}>Enregistrer</Button>
                <div className="md:col-span-4"><FeedbackMessage feedback={feedback[key]} /></div>
              </form>
            );
          })}
          {zones.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">Aucun poste ni fosse configuré.</p>}
        </div>
      </section>

      <section id="equipe" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700"><Users className="h-5 w-5" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Équipe technique · Ressources</h2>
            <p className="mt-1 text-sm text-slate-500">Les techniciens sont des ressources de capacité, sans compte utilisateur.</p>
          </div>
        </div>

        <form onSubmit={submit("new-mecanicien", saveMecanicien)} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[minmax(160px,1fr)_minmax(190px,1fr)_auto_auto] md:items-end">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Nom du technicien
            <Input name="nom" required minLength={2} maxLength={120} placeholder="Nom et prénom" />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Spécialité
            <Select name="specialite" defaultValue="POLYVALENT">
              {SPECIALITES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input name="estActif" type="checkbox" defaultChecked className="h-4 w-4 accent-[#1e3a5f]" />
            Actif
          </label>
          <Button type="submit" disabled={busy}><Plus className="h-4 w-4" />Ajouter</Button>
          <div className="md:col-span-4"><FeedbackMessage feedback={feedback["new-mecanicien"]} /></div>
        </form>

        <div className="space-y-4">
          {mecaniciens.map((mecanicien) => {
            const key = `mecanicien-${mecanicien.id}`;
            return (
              <div key={mecanicien.id} className="rounded-xl border border-slate-200 p-4">
                <form onSubmit={submit(key, saveMecanicien)} className="grid gap-3 md:grid-cols-[minmax(160px,1fr)_minmax(190px,1fr)_auto_auto] md:items-end">
                  <input type="hidden" name="id" value={mecanicien.id} />
                  <label className="space-y-1 text-sm font-medium text-slate-700">
                    Nom
                    <Input name="nom" required minLength={2} maxLength={120} defaultValue={mecanicien.nom} />
                  </label>
                  <label className="space-y-1 text-sm font-medium text-slate-700">
                    Spécialité
                    <Select name="specialite" defaultValue={mecanicien.specialite}>
                      {SPECIALITES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </Select>
                  </label>
                  <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                    <input name="estActif" type="checkbox" defaultChecked={mecanicien.estActif} className="h-4 w-4 accent-[#1e3a5f]" />
                    Actif
                  </label>
                  <Button type="submit" variant="outline" disabled={busy}>Enregistrer</Button>
                </form>
                <FeedbackMessage feedback={feedback[key]} />
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <CalendarClock className="h-4 w-4 text-slate-500" />Absences et formations à venir
                  </h3>
                  {mecanicien.indisponibilites.length ? (
                    <ul className="space-y-2">
                      {mecanicien.indisponibilites.map((absence) => {
                        const absenceKey = `absence-delete-${absence.id}`;
                        return (
                          <li key={absence.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm">
                            <span className="text-slate-700">
                              <strong>{absence.motif}</strong>
                              <span className="ml-2 text-slate-500">{formatDate(absence.dateDebut)} – {formatDate(absence.dateFin)}</span>
                            </span>
                            <form onSubmit={submit(absenceKey, deleteIndisponibilite)}>
                              <input type="hidden" name="id" value={absence.id} />
                              <Button type="submit" variant="ghost" size="sm" disabled={busy} aria-label={`Supprimer l'absence ${absence.motif}`}>
                                <Trash2 className="h-4 w-4 text-red-600" />Retirer
                              </Button>
                            </form>
                            <div className="w-full"><FeedbackMessage feedback={feedback[absenceKey]} /></div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="text-sm text-slate-500">Aucune indisponibilité à venir.</p>}
                </div>
              </div>
            );
          })}
          {mecaniciens.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">Aucun technicien configuré.</p>}
        </div>

        <form onSubmit={submitAbsence} className="mt-5 grid gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.2fr_auto] lg:items-end">
          <div className="md:col-span-2 lg:col-span-5">
            <h3 className="font-semibold text-slate-900">Déclarer une absence ou formation constructeur</h3>
            <p className="mt-1 text-xs text-slate-600">La période sera retirée automatiquement de la capacité réservable du technicien.</p>
          </div>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Technicien
            <Select name="mecanicienId" required defaultValue="">
              <option value="" disabled>Choisir une ressource active</option>
              {mecaniciens.filter((mecanicien) => mecanicien.estActif).map((mecanicien) => (
                <option key={mecanicien.id} value={mecanicien.id}>{mecanicien.nom} · {SPECIALITE_LABELS[mecanicien.specialite]}</option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Début
            <Input type="datetime-local" name="dateDebut" required />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Fin
            <Input type="datetime-local" name="dateFin" required />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Motif
            <Input name="motif" required minLength={2} maxLength={200} placeholder="Formation MAN CATS, congé…" />
          </label>
          <Button type="submit" variant="orange" disabled={busy || !mecaniciens.some((mecanicien) => mecanicien.estActif)}>
            <Plus className="h-4 w-4" />Déclarer
          </Button>
          <div className="md:col-span-2 lg:col-span-5"><FeedbackMessage feedback={feedback.absence} /></div>
        </form>
      </section>

      <section id="configuration" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><Settings2 className="h-5 w-5" /></div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Configuration atelier & notifications</h2>
            <p className="mt-1 text-sm text-slate-500">Les informations de filiale et le mode de notification sont pilotés par la configuration serveur.</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">Filiale</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-slate-500">ATELIER_NOM</dt><dd className="font-medium text-slate-800">{atelierNom}</dd></div>
              <div><dt className="text-slate-500">ATELIER_ADRESSE</dt><dd className="font-medium text-slate-800">{atelierAdresse}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">À modifier dans les variables d&apos;environnement du déploiement.</p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Bell className="h-4 w-4" />Notifications</h3>
            <p className="mt-3 text-sm text-slate-500">Mode actif</p>
            <span className={`mt-1 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${notificationsMode === "mock" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
              <span className={`h-2 w-2 rounded-full ${notificationsMode === "mock" ? "bg-amber-500" : "bg-emerald-500"}`} />
              {notificationsMode.toUpperCase()}
            </span>
            <p className="mt-3 text-xs text-slate-500">Valeur définie par la variable serveur NOTIFICATIONS_MODE.</p>
          </div>

          <form onSubmit={submit("seuil", saveSeuilVerification)} className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
            <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Clock3 className="h-4 w-4" />Seuil « pointage à vérifier »</h3>
            <p className="mt-1 text-sm text-slate-500">Un pointage ouvert depuis plus de ce nombre d&apos;heures est marqué « à vérifier » automatiquement.</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="space-y-1 text-sm font-medium text-slate-700">
                Heures (1 à 72)
                <Input name="seuilVerificationHeures" type="number" min={1} max={72} step={1} required defaultValue={seuilVerificationHeures} className="w-32" />
              </label>
              <Button type="submit" disabled={busy}>Enregistrer</Button>
            </div>
            <div className="mt-2"><FeedbackMessage feedback={feedback.seuil} /></div>
          </form>

          <div className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
            <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Clock3 className="h-4 w-4" />Horaires et durées standard</h3>
            <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="font-medium text-slate-700">Ouverture</p>
                <p className="mt-1 text-slate-600">Lundi – vendredi · {String(horaires.semaine.debut).padStart(2, "0")}h–{String(horaires.semaine.fin).padStart(2, "0")}h</p>
                <p className="text-slate-600">Samedi · {String(horaires.samedi.debut).padStart(2, "0")}h–{String(horaires.samedi.fin).padStart(2, "0")}h · Fermé dimanche</p>
              </div>
              <div>
                <p className="font-medium text-slate-700">Durées d&apos;intervention par défaut</p>
                <ul className="mt-1 grid grid-cols-2 gap-x-3 text-slate-600">
                  <li>Diagnostic · {durees.DIAGNOSTIC} min</li>
                  <li>Révision · {durees.REVISION} min</li>
                  <li>Panne mécanique · {durees.PANNE_MECANIQUE} min</li>
                  <li>Urgence · {durees.URGENCE} min</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
