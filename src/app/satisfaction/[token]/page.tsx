import { Suspense } from "react";
import SatisfactionClient from "./SatisfactionClient";

export default function SatisfactionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-600">Chargement...</div>}>
      <SatisfactionContent params={params} />
    </Suspense>
  );
}

async function SatisfactionContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SatisfactionClient token={token} />;
}
