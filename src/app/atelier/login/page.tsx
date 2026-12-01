import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAtelierUser } from "@/lib/auth/atelier-session";
import { LoginForm } from "./LoginForm";

export default function AtelierLoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#1C2530] text-white">Chargement…</div>}>
      <LoginGate />
    </Suspense>
  );
}

async function LoginGate() {
  const user = await getCurrentAtelierUser();
  if (user) redirect("/atelier/planning");
  return <LoginForm />;
}
