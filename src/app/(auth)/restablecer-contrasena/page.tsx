import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/restablecer-contrasena">) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && token.length >= 10 && token.length <= 2000;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Elige una contraseña nueva</h1>
        <p className="mt-1 text-sm text-zinc-600">Al guardarla se cerrarán todas las sesiones abiertas con tu cuenta.</p>
      </div>
      {valid ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert tone="error">
          El enlace no es válido. Pide uno nuevo desde{" "}
          <Link href="/recuperar-contrasena" className="font-medium underline">
            recuperar contraseña
          </Link>
          .
        </Alert>
      )}
    </div>
  );
}
