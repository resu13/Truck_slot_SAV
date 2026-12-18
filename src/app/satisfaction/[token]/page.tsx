import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";

export default function SatisfactionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-600">Redirection vers le dossier sécurisé…</div>}>
      <SatisfactionRedirect params={params} />
    </Suspense>
  );
}

async function SatisfactionRedirect({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (await getCurrentAtelierUser()) redirect("/sav/rdv");
  const { token } = await params;
  redirect(`/rdv/${encodeURIComponent(token)}#enquete`);
  return null;
}
