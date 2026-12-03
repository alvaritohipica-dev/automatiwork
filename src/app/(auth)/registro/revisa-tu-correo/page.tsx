import type { Metadata } from "next";
import Link from "next/link";
import { ResendVerificationForm } from "./resend-form";

export const metadata: Metadata = { title: "Revisa tu correo" };

export default function CheckEmailPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Revisa tu correo</h1>
        <p className="mt-2 text-sm text-zinc-700">
          Si los datos son correctos, te hemos enviado un correo con un enlace para confirmar tu cuenta. El enlace caduca en 24 horas.
        </p>
        <p className="mt-2 text-sm text-zinc-700">Si no lo ves en unos minutos, revisa la carpeta de correo no deseado.</p>
      </div>
      <details className="rounded-lg border border-zinc-200 p-4">
        <summary className="cursor-pointer text-sm font-medium text-zinc-800">¿No te ha llegado? Pide otro enlace</summary>
        <div className="mt-4">
          <ResendVerificationForm />
        </div>
      </details>
      <p className="text-center text-sm">
        <Link href="/entrar" className="font-medium text-brand-700 hover:underline">
          Volver a la página de acceso
        </Link>
      </p>
    </div>
  );
}
