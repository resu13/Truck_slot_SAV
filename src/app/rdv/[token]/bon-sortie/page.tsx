import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { genererBonSortieHTML } from "@/lib/pdf/bon-sortie";
import { PrintButton } from "./PrintButton";
import { Button } from "@/components/ui/button";
import { ClientPortalNavbar } from "@/components/ClientPortalNavbar";

export default function BonSortiePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <>
      <ClientPortalNavbar />
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-600">Chargement du bon de sortie...</div>}>
        <BonSortieContent params={params} />
      </Suspense>
    </>
  );
}

async function BonSortieContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const rdv = await prisma.rendezVous.findUnique({
    where: { tokenAnnulation: token },
    include: {
      client: true,
      camion: true,
      travee: true,
      mecanicien: true,
    },
  });

  if (!rdv) {
    notFound();
  }

  const html = genererBonSortieHTML(rdv);

  return (
    <div className="bon-sortie-page min-h-screen bg-slate-100 py-8 px-4">
      <style>{`
        @page { size: A4; margin: 8mm; }
        @media print {
          .bon-sortie-page { min-height: 0; padding: 0; background: white; }
          #bon-sortie-document {
            width: 194mm;
            zoom: var(--bon-sortie-scale, 1);
            overflow-wrap: anywhere;
          }
          #bon-sortie-document > div {
            max-width: none !important;
            padding: 8px !important;
            border: 0 !important;
            border-radius: 0 !important;
            font-size: 12px;
            line-height: 1.25;
          }
        }
      `}</style>
      <div className="max-w-3xl mx-auto mb-4 flex items-center justify-between no-print">
        <Link href={`/rdv/${token}`}>
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Retour au dossier
          </Button>
        </Link>
        <PrintButton />
      </div>

      <div id="bon-sortie-document" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
