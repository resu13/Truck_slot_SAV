import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";
import { prisma } from "@/lib/prisma";
import {
  buildEnqueteExportUrl,
  buildEnquetePageUrl,
  buildEnquetesWhere,
  buildEnquetePeriodWhere,
  getEnqueteStartDate,
  parseEnqueteFilters,
  percentage,
} from "@/lib/atelier/enquetes";
import { AtelierPageHeader } from "../AtelierPageHeader";

type SearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 20;

function moyenne(value: number | null): string {
  return (value ?? 0).toFixed(1);
}

function Etoiles({ note }: { note: number }) {
  return (
    <span className="whitespace-nowrap" aria-label={`${note} sur 5`}>
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} className={index < note ? "text-amber-500" : "text-slate-300"} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

export default function EnquetesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 p-8 text-center text-slate-600">Chargement des enquêtes…</div>}>
      <EnquetesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function EnquetesContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  if (!hasAtelierManagementAccess(user.role)) redirect("/sav/rdv");

  const params = await searchParams;
  const parsed = parseEnqueteFilters(params);
  if (!parsed.success) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AtelierPageHeader userName={user.nom} userRole={user.role} title="Enquêtes de satisfaction" />
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {parsed.message}
          </div>
        </main>
      </div>
    );
  }

  const filters = parsed.data;
  const now = new Date();
  const periodWhere = buildEnquetePeriodWhere(filters.period, now);
  const start = getEnqueteStartDate(filters.period, now);
  const closedRdvWhere = {
    statut: "CLOTURE" as const,
    ...(start ? { updatedAt: { gte: start } } : {}),
  };
  const where = buildEnquetesWhere(filters, now);
  const [aggregate, responsesYes, alertCount, closedCount, closedWithSurvey, surveys, filteredCount] = await Promise.all([
    prisma.enqueteSatisfaction.aggregate({
      where: periodWhere,
      _avg: {
        noteGlobale: true,
        noteAccueil: true,
        noteDelai: true,
        noteQualiteIntervention: true,
      },
      _count: { _all: true },
    }),
    prisma.enqueteSatisfaction.count({ where: { ...periodWhere, recommandeAtelier: true } }),
    prisma.enqueteSatisfaction.count({ where: { ...periodWhere, noteGlobale: { lte: 2 } } }),
    prisma.rendezVous.count({ where: closedRdvWhere }),
    prisma.enqueteSatisfaction.count({
      where: {
        ...periodWhere,
        rendezVous: { is: closedRdvWhere },
      },
    }),
    prisma.enqueteSatisfaction.findMany({
      where,
      include: {
        rendezVous: {
          select: {
            numeroTicket: true,
            tokenAnnulation: true,
            camion: { select: { immatriculation: true, modele: true } },
            mecanicien: { select: { nom: true } },
            travee: { select: { nom: true } },
          },
        },
      },
      orderBy: { soumisLe: "desc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.enqueteSatisfaction.count({ where }),
  ]);
  const responseRate = percentage(closedWithSurvey, closedCount);
  const pages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));

  return (
    <div className="min-h-screen bg-slate-50">
      <AtelierPageHeader userName={user.nom} userRole={user.role} title="Enquêtes de satisfaction" />
      <main className="mx-auto max-w-[1400px] space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Qualité de service après-vente</p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">Enquêtes de satisfaction client</h1>
          </div>
          <Link href={buildEnqueteExportUrl(filters)}>
            <Button className="bg-[#00843D] text-white hover:bg-[#006b31]">Exporter les enquêtes (CSV)</Button>
          </Link>
        </div>

        <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Période
            <select name="period" defaultValue={filters.period} className="block h-10 min-w-48 rounded-md border border-slate-300 bg-white px-3">
              <option value="30j">30 derniers jours</option>
              <option value="trimestre">Trimestre en cours</option>
              <option value="annee">Année en cours</option>
              <option value="tout">Tout</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Retours
            <select name="filter" defaultValue={filters.filter} className="block h-10 min-w-52 rounded-md border border-slate-300 bg-white px-3">
              <option value="TOUTES">Toutes les notes</option>
              <option value="ALERTES">Alertes (≤ 2 étoiles)</option>
              <option value="POSITIVES">Positives (4–5 étoiles)</option>
              <option value="COMMENTAIRES">Avec commentaire uniquement</option>
            </select>
          </label>
          <Button type="submit">Appliquer</Button>
        </form>

        <section aria-label="Indicateurs de satisfaction" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Note globale moyenne</p>
            <p className="mt-2 text-3xl font-extrabold text-[#0F172A]">{moyenne(aggregate._avg.noteGlobale)} <span className="text-lg font-semibold text-slate-500">/ 5</span></p>
            <p className="mt-1 text-xs text-slate-500">{aggregate._count._all} enquête(s) · taux de réponse {responseRate}%</p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Accueil réception</p>
            <p className="mt-2 text-3xl font-extrabold text-[#0F172A]">{moyenne(aggregate._avg.noteAccueil)} <span className="text-lg font-semibold text-slate-500">/ 5</span></p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Respect des délais</p>
            <p className="mt-2 text-3xl font-extrabold text-[#0F172A]">{moyenne(aggregate._avg.noteDelai)} <span className="text-lg font-semibold text-slate-500">/ 5</span></p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Qualité technique</p>
            <p className="mt-2 text-3xl font-extrabold text-[#0F172A]">{moyenne(aggregate._avg.noteQualiteIntervention)} <span className="text-lg font-semibold text-slate-500">/ 5</span></p>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-600">Taux de recommandation</p>
            <p className="mt-2 text-3xl font-extrabold text-[#0F172A]">{percentage(responsesYes, aggregate._count._all)}<span className="text-lg font-semibold text-slate-500"> %</span></p>
            <p className="mt-1 text-xs text-slate-500">{responsesYes} réponse(s) « Oui »</p>
          </article>
          <article className="rounded-xl border border-red-200 bg-red-50 p-5 shadow-sm">
            <p className="text-sm font-semibold text-red-800">Alertes d&apos;insatisfaction</p>
            <p className="mt-2 text-3xl font-extrabold text-red-900">{alertCount}</p>
            <p className="mt-1 text-xs text-red-800">Note globale ≤ 2/5</p>
          </article>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">Retours clients</h2>
            <p className="text-sm text-slate-600">{filteredCount} retour(s) correspondant au filtre.</p>
          </div>
          {surveys.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
              Aucune enquête ne correspond à ces critères.
            </div>
          ) : (
            <div className="space-y-3">
              {surveys.map((survey) => (
                <article key={survey.id} className={`rounded-xl border bg-white p-5 shadow-sm ${survey.noteGlobale <= 2 ? "border-red-200" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                        <Etoiles note={survey.noteGlobale} />
                        <span>{survey.noteGlobale}/5</span>
                        {survey.noteGlobale <= 2 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">Alerte</span>}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Reçu le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(survey.soumisLe)}
                      </p>
                    </div>
                    {user.role === "DIRECTEUR_GENERAL" ? (
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {survey.rendezVous.numeroTicket} · {survey.rendezVous.camion.immatriculation}
                      </span>
                    ) : (
                      <Link href={`/rdv/${survey.rendezVous.tokenAnnulation}`} className="text-sm font-semibold text-[#0F172A] underline underline-offset-2">
                        {survey.rendezVous.numeroTicket} · {survey.rendezVous.camion.immatriculation}
                      </Link>
                    )}
                  </div>
                  <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <p>Accueil : <Etoiles note={survey.noteAccueil} /></p>
                    <p>Délais : <Etoiles note={survey.noteDelai} /></p>
                    <p>Qualité technique : <Etoiles note={survey.noteQualiteIntervention} /></p>
                    <p>Recommandation : <strong>{survey.recommandeAtelier ? "Oui" : "Non"}</strong></p>
                  </div>
                  <p className="mt-3 text-xs text-slate-600">
                    {survey.rendezVous.camion.modele} · Emplacement : {survey.rendezVous.travee?.nom || "Non renseigné"} · Mécanicien : {survey.rendezVous.mecanicien?.nom || "Non affecté"}
                  </p>
                  {survey.commentaire && (
                    <div className="mt-4 rounded-lg bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Remarques ou suggestions</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{survey.commentaire}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Page {filters.page} sur {pages}</span>
            <div className="flex gap-2">
              {filters.page > 1 && <Link href={buildEnquetePageUrl(filters, filters.page - 1)}><Button variant="outline">Précédent</Button></Link>}
              {filters.page < pages && <Link href={buildEnquetePageUrl(filters, filters.page + 1)}><Button variant="outline">Suivant</Button></Link>}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
