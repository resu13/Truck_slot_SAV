"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompanyLogo } from "@/components/CompanyHeaderInfo";
import { TruckBackground } from "@/components/TruckBackground";
import { loginAtelierAction, type LoginActionState } from "./actions";

const initialState: LoginActionState = { error: null };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAtelierAction, initialState);
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center px-4 py-10">
      <TruckBackground overlayClassName="bg-[#1C2530]/65" />
      <section className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="bg-[#1C2530] px-6 py-7 text-white sm:px-8">
          <div className="flex items-center gap-3">
            <CompanyLogo />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">TruckSlot · SAV</p>
              <h1 className="text-xl font-bold">Atelier MAN</h1>
            </div>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-slate-300">
            Connexion réservée au personnel habilité de l&apos;atelier MAN Truck &amp; Bus.
          </p>
        </div>

        <form action={formAction} className="space-y-5 px-6 py-7 sm:px-8">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">
              E-mail professionnel
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              required
              maxLength={254}
              placeholder="prenom.nom@atelier-man.fr"
              className="h-11"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-700">
              Mot de passe
            </label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={passwordVisible ? "text" : "password"}
                autoComplete="current-password"
                required
                maxLength={72}
                className="h-11 pr-12"
              />
              <button
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                aria-pressed={passwordVisible}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500 hover:text-slate-800"
              >
                {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {state.error && (
            <div role="alert" className="rounded-lg border border-[#E40045]/25 bg-[#E40045]/5 px-3 py-2.5 text-sm text-[#B00035]">
              {state.error}
            </div>
          )}

          <Button type="submit" disabled={pending} className="h-11 w-full bg-[#1C2530] hover:bg-slate-700">
            <LockKeyhole className="h-4 w-4" />
            {pending ? "Connexion…" : "Se connecter"}
          </Button>

          <p className="text-center text-xs text-slate-500">
            Réservé aux rôles Chef d&apos;atelier et Réceptionnaire.
          </p>
        </form>
      </section>
    </main>
  );
}
