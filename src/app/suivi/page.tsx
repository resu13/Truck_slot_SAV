"use client";

import { FormEvent, useState, useTransition } from "react";
import { KeyRound, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ouvrirSuiviTicket } from "./actions";
import { TruckBackground } from "@/components/TruckBackground";
import { ClientPortalNavbar } from "@/components/ClientPortalNavbar";

export default function SuiviTicketPage() {
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setErreur(null);
    startTransition(async () => {
      const result = await ouvrirSuiviTicket(data);
      if (result && "error" in result) setErreur(result.error);
    });
  }

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <TruckBackground overlayClassName="bg-white/40" />
      <ClientPortalNavbar />
      <main className="relative flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle className="text-2xl text-[#1e3a5f]">Suivi d&apos;un ticket SAV MAN</CardTitle>
            <CardDescription>
              Saisissez votre référence de dossier et le jeton du lien sécurisé reçu à la réservation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Numéro de ticket
                <Input
                  name="numeroTicket"
                  required
                  pattern="MAN-[0-9]{4}-[0-9]{4}"
                  maxLength={13}
                  placeholder="MAN-2026-0042"
                  autoCapitalize="characters"
                  autoComplete="off"
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Jeton sécurisé
                <Input
                  name="jeton"
                  required
                  minLength={20}
                  maxLength={64}
                  placeholder="Jeton présent dans votre lien sécurisé"
                  autoComplete="off"
                />
              </label>
              <p className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs leading-relaxed text-blue-900">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                Le numéro de ticket identifie le dossier. Le jeton garde l&apos;accès à votre VIN et à vos actions de gestion privé.
              </p>
              {erreur && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erreur}</p>}
              <Button type="submit" className="w-full" disabled={pending}>
                <Search className="h-4 w-4" />
                {pending ? "Vérification…" : "Ouvrir mon suivi"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
