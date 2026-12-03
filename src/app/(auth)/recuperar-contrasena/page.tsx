import type { Metadata } from "next";
import Link from "next/link";
import { RequestResetForm } from "./request-reset-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RequestResetPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Recuperar contraseña</h1>
        <p className="mt-1 text-sm text-zinc-600">Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.</p>
      </div>
      <RequestResetForm />
      <p className="text-center text-sm">
        <Link href="/entrar" className="font-medium text-brand-700 hover:underline">
          Volver a la página de acceso
        </Link>
      </p>
    </div>
  );
}
