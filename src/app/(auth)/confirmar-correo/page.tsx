import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { VerifyEmailForm } from "./verify-email-form";

export const metadata: Metadata = { title: "Confirmar correo" };

/**
 * El enlace del correo trae aquí. La confirmación NO ocurre al abrir la página
 * (los antivirus de correo abren enlaces solos), sino al pulsar el botón.
 */
export default async function VerifyEmailPage({ searchParams }: PageProps<"/confirmar-correo">) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && token.length >= 10 && token.length <= 4000;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Confirmar correo</h1>
        <p className="mt-1 text-sm text-zinc-600">Pulsa el botón para terminar de activar tu cuenta.</p>
      </div>
      {valid ? (
        <VerifyEmailForm token={token} />
      ) : (
        <Alert tone="error">
          El enlace no es válido.{" "}
          <Link href="/entrar" className="font-medium underline">
            Entra con tu correo y contraseña
          </Link>{" "}
          y te enviaremos uno nuevo.
        </Alert>
      )}
    </div>
  );
}
