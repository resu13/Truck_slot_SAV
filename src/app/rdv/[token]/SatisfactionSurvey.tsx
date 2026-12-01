"use client";

import { useActionState, useId, useState } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { EnqueteActionState } from "./actions";
import { soumettreEnqueteAction } from "./actions";
import type { SatisfactionDetails } from "./types";

const initialState: EnqueteActionState = { status: "idle" };

const RATING_FIELDS = [
  { name: "noteGlobale", label: "Satisfaction globale" },
  { name: "noteAccueil", label: "Accueil réception" },
  { name: "noteDelai", label: "Respect des délais" },
  { name: "noteQualiteIntervention", label: "Qualité de l'intervention" },
] as const;

function RatingInput({ name, label }: { name: string; label: string }) {
  const idPrefix = useId();
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState(0);

  return (
    <fieldset className="rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-800">{label}</legend>
      <div className="mt-1 flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
        {[1, 2, 3, 4, 5].map((note) => {
          const id = `${idPrefix}-${name}-${note}`;
          return (
            <span key={note} onMouseEnter={() => setHovered(note)}>
              <label className="cursor-pointer rounded p-1">
                <input
                  id={id}
                  type="radio"
                  name={name}
                  value={note}
                  required
                  checked={selected === note}
                  onChange={() => setSelected(note)}
                  aria-label={`${note} sur 5 étoiles`}
                  className="peer sr-only"
                />
                <Star
                  aria-hidden="true"
                  className={`h-7 w-7 ${(hovered || selected) >= note ? "fill-amber-400 text-amber-500" : "text-slate-300"} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#E4002B]`}
                />
              </label>
            </span>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-slate-500">Choisissez une note de 1 à 5</p>
    </fieldset>
  );
}

function Etoiles({ note }: { note: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          aria-hidden="true"
          className={`h-4 w-4 ${value <= note ? "fill-amber-400 text-amber-500" : "text-slate-300"}`}
        />
      ))}
    </span>
  );
}

function Recapitulatif({ survey }: { survey: SatisfactionDetails }) {
  const rows = [
    ["Satisfaction globale", survey.noteGlobale],
    ["Accueil réception", survey.noteAccueil],
    ["Respect des délais", survey.noteDelai],
    ["Qualité de l'intervention", survey.noteQualiteIntervention],
  ] as const;

  return (
    <div className="space-y-4" aria-live="polite">
      <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <h3 className="font-semibold">Merci pour votre retour</h3>
          <p className="mt-1 text-sm">Votre évaluation a été enregistrée le {new Date(survey.soumisLe).toLocaleDateString("fr-FR")}.</p>
        </div>
      </div>
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-4">
        {rows.map(([label, note]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-sm text-slate-700">{label}</dt>
            <dd className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Etoiles note={note} /> {note}/5
            </dd>
          </div>
        ))}
        <div className="py-3 text-sm text-slate-700">
          Recommanderiez-vous notre atelier MAN ?{" "}
          <strong>{survey.recommandeAtelier ? "Oui" : "Non"}</strong>
        </div>
        {survey.commentaire && (
          <div className="py-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Remarques ou suggestions</dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{survey.commentaire}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function SatisfactionSurvey({
  token,
  initialSurvey,
}: {
  token: string;
  initialSurvey: SatisfactionDetails | null;
}) {
  const [state, formAction, isPending] = useActionState(soumettreEnqueteAction, initialState);
  const savedSurvey = state.status === "success" ? state.survey : initialSurvey;

  return (
    <section id="enquete" className="scroll-mt-6 space-y-4 border-t border-slate-100 pt-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[#E4002B]">Votre avis compte</p>
        <h2 className="mt-1 text-lg font-bold text-[#0F172A]">Évaluez votre passage en atelier MAN</h2>
        <p className="mt-1 text-sm text-slate-600">Quelques réponses nous aident à améliorer la qualité de notre service.</p>
      </div>

      {savedSurvey ? (
        <Recapitulatif survey={savedSurvey} />
      ) : (
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="token" value={token} />
          <div className="grid gap-4 sm:grid-cols-2">
            {RATING_FIELDS.map(({ name, label }) => (
              <RatingInput key={name} name={name} label={label} />
            ))}
          </div>

          <fieldset className="rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">Recommanderiez-vous notre atelier MAN ?</legend>
            <div className="mt-2 flex gap-3">
              {[
                { label: "Oui", value: "true" },
                { label: "Non", value: "false" },
              ].map(({ label, value }) => (
                <label key={value} className="cursor-pointer">
                  <input type="radio" name="recommandeAtelier" value={value} required className="peer sr-only" />
                  <span className="inline-flex min-w-20 justify-center rounded-lg border border-slate-300 px-5 py-2 text-sm font-semibold text-slate-700 peer-checked:border-[#0F172A] peer-checked:bg-[#0F172A] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#E4002B]">
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="commentaire-enquete" className="text-sm font-semibold text-slate-800">
              Remarques ou suggestions <span className="font-normal text-slate-500">(facultatif)</span>
            </label>
            <Textarea
              id="commentaire-enquete"
              name="commentaire"
              maxLength={2000}
              placeholder="Votre commentaire..."
              rows={4}
            />
          </div>

          {state.status === "error" && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {state.message}
            </p>
          )}

          {state.status === "success" && (
            <p role="status" className="text-sm text-emerald-800">{state.message}</p>
          )}

          <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
            {isPending ? "Enregistrement..." : "Envoyer mon évaluation"}
          </Button>
        </form>
      )}
    </section>
  );
}
