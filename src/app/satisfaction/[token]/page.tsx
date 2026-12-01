import { Suspense } from "react";
import { redirect } from "next/navigation";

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
  const { token } = await params;
  redirect(`/rdv/${encodeURIComponent(token)}#enquete`);
  return null;
}
