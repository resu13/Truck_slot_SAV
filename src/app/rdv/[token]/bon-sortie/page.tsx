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
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto mb-4 flex items-center justify-between no-print">
        <Link href={`/rdv/${token}`}>
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Retour au dossier
          </Button>
        </Link>
        <PrintButton />
      </div>

      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
