import { Suspense } from "react";
import { notFound } from "next/navigation";
import GestionRdvClient from "./GestionRdvClient";
import { ATELIER_ADRESSE } from "@/lib/constants";
import { getRdvClientDetails } from "@/lib/rdv-client-details";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { ClientPortalNavbar } from "@/components/ClientPortalNavbar";

export default function GestionRdvPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <>
      <ClientPortalNavbar />
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-600">Chargement de votre dossier...</div>}>
        <GestionRdvContent params={params} />
      </Suspense>
    </>
  );
}

async function GestionRdvContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [rdv, atelierUser] = await Promise.all([
    getRdvClientDetails(token),
    getCurrentAtelierUser(),
  ]);
  if (!rdv) notFound();
  return <GestionRdvClient token={token} initialRdv={rdv} atelierAdresse={ATELIER_ADRESSE} peutRepondreEnquete={!atelierUser} />;
}
