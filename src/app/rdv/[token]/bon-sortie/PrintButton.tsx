"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  useEffect(() => {
    function fitPrintPage() {
      const documentElement = document.getElementById("bon-sortie-document");
      if (!documentElement) return;
      documentElement.style.removeProperty("--bon-sortie-scale");
      const height = documentElement.getBoundingClientRect().height;
      const printableHeight = (277 * 96) / 25.4;
      if (height > printableHeight) {
        documentElement.style.setProperty("--bon-sortie-scale", String(printableHeight / height));
      }
    }

    function resetPrintPage() {
      document.getElementById("bon-sortie-document")?.style.removeProperty("--bon-sortie-scale");
    }

    window.addEventListener("beforeprint", fitPrintPage);
    window.addEventListener("afterprint", resetPrintPage);
    return () => {
      window.removeEventListener("beforeprint", fitPrintPage);
      window.removeEventListener("afterprint", resetPrintPage);
    };
  }, []);

  return (
    <Button onClick={() => window.print()}>
      <Printer className="h-4 w-4" />
      Imprimer / Enregistrer en PDF
    </Button>
  );
}
