"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Star, CheckCircle2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function SatisfactionPage() {
  const params = useParams<{ token: string }>();
  const [note, setNote] = useState<number>(0);
  const [hover, setHover] = useState<number>(0);
  const [commentaire, setCommentaire] = useState("");
  const [loading, setLoading] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (note === 0) {
      setErreur("Veuillez sélectionner une note de 1 à 5 étoiles.");
      return;
    }
    setLoading(true);
    setErreur(null);

    try {
      const res = await fetch("/api/satisfaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: params.token,
          note,
          commentaire,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErreur(data.error ?? "Impossible d'enregistrer votre avis.");
      } else {
        setEnvoye(true);
      }
    } catch {
      setErreur("Erreur réseau. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 text-3xl">🚛</div>
          <CardTitle className="text-[#1e3a5f] text-2xl">
            Enquête de satisfaction
          </CardTitle>
          <CardDescription>
            Comment s&apos;est passée votre prise en charge à l&apos;atelier TruckSlot SAV ?
          </CardDescription>
        </CardHeader>
        <CardContent>
          {envoye ? (
            <div className="text-center py-6 space-y-4">
              <CheckCircle2 className="h-14 w-14 text-[#22c55e] mx-auto animate-bounce" />
              <h3 className="text-xl font-bold text-slate-900">
                Merci pour votre retour !
              </h3>
              <p className="text-sm text-slate-600">
                Votre note de {note}/5 a bien été transmise à notre équipe atelier.
              </p>
              <Link href="/">
                <Button variant="outline" className="mt-2">
                  <ArrowLeft className="h-4 w-4" />
                  Retour à l&apos;accueil
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex flex-col items-center gap-2">
                <Label>Votre note globale</Label>
                <div className="flex items-center gap-2 pt-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = (hover || note) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setNote(star)}
                        onMouseEnter={() => setHover(star)}
                        onMouseLeave={() => setHover(0)}
                        className="p-1 transition-transform hover:scale-110"
                        aria-label={`${star} étoile(s)`}
                      >
                        <Star
                          className={`h-10 w-10 ${
                            active
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                {note > 0 && (
                  <span className="text-sm font-medium text-[#1e3a5f]">
                    Note sélectionnée : {note} / 5
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="commentaire">Commentaire (optionnel)</Label>
                <Textarea
                  id="commentaire"
                  placeholder="Délai, accueil, qualité de la réparation..."
                  value={commentaire}
                  onChange={(e) => setCommentaire(e.target.value)}
                />
              </div>

              {erreur && (
                <p className="text-sm text-red-600 font-medium">{erreur}</p>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? "Envoi en cours..." : "Envoyer mon avis"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
