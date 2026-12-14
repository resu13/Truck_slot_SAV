import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { hasAtelierManagementAccess } from "@/lib/auth/atelier-role";
import { prisma } from "@/lib/prisma";
import {
  buildHistoriqueExportUrl,
  buildHistoriqueUrl,
  buildHistoriqueWhere,
  GAMMES_MAN,
  HISTORIQUE_PAGE_SIZE,
  parseHistoriqueFilters,
} from "@/lib/atelier/historique";
import { STATUTS_COULEURS, STATUTS_LABELS, TYPES_INTERVENTION_LABELS } from "@/lib/constants";
import { AtelierPageHeader } from "../AtelierPageHeader";

type SearchParams = Record<string, string | string[] | undefined>;

const CONTRAT_LABELS: Record<string, string> = {
  GARANTIE_CONSTRUCTEUR: "Garantie constructeur",
  CONTRAT_SERVICECARE: "Contrat ServiceCare",
  HORS_GARANTIE: "Hors garantie",
};

function dateHeure(value: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Casablanca",
    ...options,
  }).format(value);
}

export default function HistoriquePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 p-8 text-center text-slate-600">Chargement de l&apos;historique atelier…</div>}>
      <HistoriqueContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HistoriqueContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await getCurrentAtelierUser();
  if (!user) redirect("/atelier/login");
  if (!hasAtelierManagementAccess(user.role)) redirect("/sav/rdv");

  const params = await searchParams;
  const parsed = parseHistoriqueFilters(params);
  if (!parsed.success) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AtelierPageHeader userName={user.nom} userRole={user.role} title="Historique des demandes" />
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {parsed.message}
          </div>
        </main>
      </div>
    );
  }

  const filters = parsed.data;
  const where = buildHistoriqueWhere(filters);
  const [rdvs, total] = await Promise.all([
    prisma.rendezVous.findMany({
      where,
      include: {
        client: { select: { raisonSociale: true, chauffeurNom: true, typeContrat: true } },
        camion: { select: { immatriculation: true, vin: true, modele: true } },
        travee: { select: { nom: true } },
        mecanicien: { select: { nom: true } },
        enqueteSatisfaction: { select: { noteGlobale: true } },
      },
      orderBy: [{ dateDebut: "desc" }, { numeroTicket: "desc" }],
      skip: (filters.page - 1) * HISTORIQUE_PAGE_SIZE,
      take: HISTORIQUE_PAGE_SIZE,
    }),
    prisma.rendezVous.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / HISTORIQUE_PAGE_SIZE));

  return (
    <div className="min-h-screen bg-slate-50">
      <AtelierPageHeader userName={user.nom} userRole={user.role} title="Historique des demandes" />
      <main className="mx-auto max-w-[1500px] space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Après-vente poids lourds</p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">Historique des demandes de rendez-vous</h1>
            <p className="mt-1 text-sm text-slate-600">{total} dossier(s) correspondant aux filtres.</p>
          </div>
          <Link href={buildHistoriqueExportUrl(filters)}>
            <Button className="bg-[#00843D] text-white hover:bg-[#006b31]">
              Exporter l&apos;historique (CSV / Excel)
            </Button>
          </Link>
        </div>

        <form method="get" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
          <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-2">
            Recherche
            <input
              name="q"
              type="search"
              maxLength={120}
              defaultValue={filters.q}
              placeholder="Ticket, VIN, immatriculation, société, chauffeur"
              className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
            />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Date de début
            <input name="dateDebut" type="date" defaultValue={filters.dateDebut} className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm" />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Date de fin
            <input name="dateFin" type="date" defaultValue={filters.dateFin} className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm" />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Statut
            <select name="statut" defaultValue={filters.statut} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
              <option value="TOUS">Tous</option>
              <option value="CONFIRME">Confirmé</option>
              <option value="ARRIVE">Arrivé</option>
              <option value="EN_COURS">En cours</option>
              <option value="PRET_RETRAIT">Prêt au retrait</option>
              <option value="CLOTURE">Clôturé</option>
              <option value="ANNULE">Annulé</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Prise en charge
            <select name="priseEnCharge" defaultValue={filters.priseEnCharge} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
              <option value="TOUS">Toutes</option>
              <option value="GARANTIE_CONSTRUCTEUR">Garantie constructeur</option>
              <option value="CONTRAT_SERVICECARE">Contrat ServiceCare</option>
              <option value="HORS_GARANTIE">Hors garantie</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Gamme MAN
            <select name="gamme" defaultValue={filters.gamme} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
              <option value="TOUS">Toutes</option>
              {GAMMES_MAN.map((gamme) => <option key={gamme} value={gamme}>{gamme}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Configuration
            <select name="configuration" defaultValue={filters.configuration} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
              <option value="TOUS">Toutes</option>
              <option value="SOLO">SOLO</option>
              <option value="ATTELE">ATTELE</option>
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-2 md:col-span-4">
            <Button type="submit">Appliquer les filtres</Button>
            <Link href="/atelier/historique">
              <Button type="button" variant="outline">Réinitialiser</Button>
            </Link>
          </div>
        </form>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-[1100px] w-full border-collapse text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Ticket · Date/heure</th>
                <th className="px-4 py-3">Véhicule</th>
                <th className="px-4 py-3">Client / Société</th>
                <th className="px-4 py-3">Intervention</th>
                <th className="px-4 py-3">Travée · Mécanicien</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Note client</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rdvs.map((rdv) => (
                <tr key={rdv.id} className="align-top hover:bg-slate-50">
                  <td className="px-4 py-3">
                    {user.role === "DIRECTEUR_GENERAL" ? (
                      <span className="font-mono font-bold text-[#0F172A]">{rdv.numeroTicket}</span>
                    ) : (
                      <Link href={`/rdv/${rdv.tokenAnnulation}`} className="font-mono font-bold text-[#0F172A] underline decoration-slate-300 underline-offset-2">
                        {rdv.numeroTicket}
                      </Link>
                    )}
                    <p className="mt-1 whitespace-nowrap text-xs text-slate-600">
                      {dateHeure(rdv.dateDebut, { dateStyle: "medium" })} · {dateHeure(rdv.dateDebut, { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{rdv.camion.immatriculation}</p>
                    <p className="font-mono text-xs text-slate-600">{rdv.camion.vin || "VIN non renseigné"}</p>
                    <p className="text-xs font-semibold text-slate-700">{rdv.camion.modele}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{rdv.client.raisonSociale}</p>
                    <p className="text-xs text-slate-600">{rdv.client.chauffeurNom || "Chauffeur non renseigné"}</p>
                    <p className="text-xs text-slate-500">{CONTRAT_LABELS[rdv.client.typeContrat]}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{TYPES_INTERVENTION_LABELS[rdv.typeIntervention] ?? rdv.typeIntervention}</p>
                    <p className="text-xs text-slate-500">{rdv.configurationArrivee}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{rdv.travee?.nom || "Non affectée"}</p>
                    <p className="text-xs text-slate-500">{rdv.mecanicien?.nom || "À affecter"}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUTS_COULEURS[rdv.statut] ?? "border-slate-200 bg-slate-50 text-slate-700"}`}>
                      {STATUTS_LABELS[rdv.statut] ?? rdv.statut}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {rdv.enqueteSatisfaction ? (
                      <span className="font-semibold text-slate-900" aria-label={`${rdv.enqueteSatisfaction.noteGlobale} sur 5`}>
                        {"★".repeat(rdv.enqueteSatisfaction.noteGlobale)}
                        <span className="ml-1 text-xs text-slate-600">{rdv.enqueteSatisfaction.noteGlobale}/5</span>
                      </span>
                    ) : <span className="text-xs text-slate-400">Non évalué</span>}
                  </td>
                </tr>
              ))}
              {rdvs.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">Aucune demande ne correspond à ces filtres.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
          <span>Page {filters.page} sur {pages}</span>
          <div className="flex gap-2">
            {filters.page > 1 && <Link href={buildHistoriqueUrl(filters, filters.page - 1)}><Button variant="outline">Précédent</Button></Link>}
            {filters.page < pages && <Link href={buildHistoriqueUrl(filters, filters.page + 1)}><Button variant="outline">Suivant</Button></Link>}
          </div>
        </div>
      </main>
    </div>
  );
}
