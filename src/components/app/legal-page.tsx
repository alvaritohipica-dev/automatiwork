import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";

/**
 * Páginas legales. El texto es un BORRADOR: falta completar los datos del
 * titular y que lo revise un profesional. Por eso el aviso es visible y el
 * registro público está cerrado por defecto.
 */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm font-bold tracking-tight text-brand-700">
        AUTOMATIWORK
      </Link>
      <h1 className="mt-6 text-2xl font-semibold">{title}</h1>
      <div className="mt-4">
        <Alert tone="warning">
          Borrador pendiente de completar y revisar. Los textos entre corchetes deben sustituirse por los datos reales del titular del
          servicio.
        </Alert>
      </div>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-zinc-800 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </div>
  );
}
