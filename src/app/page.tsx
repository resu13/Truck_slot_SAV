import Link from "next/link";
import { Calendar, Wrench, Bell, Clock, ShieldCheck, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CompanyFooter, CompanyLogo } from "@/components/CompanyHeaderInfo";
import { TruckBackground } from "@/components/TruckBackground";

export default function HomePage() {
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <TruckBackground overlayClassName="bg-white/35" />
      <header className="bg-[#1e3a5f] text-white shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <CompanyLogo />
            <div>
              <span className="font-extrabold text-xl tracking-tight">TruckSlot</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded bg-white/15 text-slate-200">
                SAV Poids Lourds
              </span>
            </div>
          </div>
          <nav className="flex items-center gap-3">
            <Link href="/reservation">
              <Button variant="orange" size="sm">
                Prendre RDV
              </Button>
            </Link>
            <Link href="/suivi">
              <Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
                Suivre un ticket
              </Button>
            </Link>
            <Link href="/atelier/login">
              <Button
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/10 hover:text-white"
              >
                Accès Atelier
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 bg-white/45">
        <section className="max-w-6xl mx-auto px-4 py-16 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-[#1e3a5f] text-xs font-semibold">
            <ShieldCheck className="h-4 w-4" />
            Atelier agréé Poids Lourds • Lun–Ven 08h–18h | Sam 08h–13h
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#1e3a5f] tracking-tight max-w-3xl mx-auto">
            Votre rendez-vous atelier poids lourds en moins de 2 minutes
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-2xl mx-auto">
            Réservez un créneau adapté à votre véhicule (tracteur solo ou attelé) sans création de compte, et suivez l&apos;avancement en temps réel.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link href="/reservation">
              <Button size="lg" className="text-base px-8">
                <Calendar className="h-5 w-5" />
                Prendre un rendez-vous
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/atelier/login">
              <Button size="lg" variant="outline" className="text-base px-8">
                <Wrench className="h-5 w-5" />
                Espace Chef d&apos;Atelier
              </Button>
            </Link>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 pb-16 grid sm:grid-cols-3 gap-6">
          <Card>
            <CardContent className="p-6 space-y-2">
              <div className="h-10 w-10 rounded-lg bg-blue-50 text-[#1e3a5f] flex items-center justify-center">
                <Clock className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-slate-900">Réservation en 4 étapes</h3>
              <p className="text-sm text-slate-600">
                Reconnaissance automatique par immatriculation, choix du besoin et créneaux calculés selon la disponibilité réelle des travées et mécaniciens.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-2">
              <div className="h-10 w-10 rounded-lg bg-orange-50 text-[#f97316] flex items-center justify-center">
                <Wrench className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-slate-900">Planning Atelier en direct</h3>
              <p className="text-sm text-slate-600">
                Vue timeline par travée, fiche tablette mécanicien en un clic et insertion immédiate des urgences immobilisées.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-2">
              <div className="h-10 w-10 rounded-lg bg-green-50 text-[#22c55e] flex items-center justify-center">
                <Bell className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-slate-900">Notifications automatiques</h3>
              <p className="text-sm text-slate-600">
                Confirmation immédiate, rappel J-1, alerte SMS/WhatsApp ou par email dès que le camion est prêt et bon de sortie imprimable.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>

      <CompanyFooter />
    </div>
  );
}
