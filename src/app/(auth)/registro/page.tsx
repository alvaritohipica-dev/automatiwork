import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { getSession } from "@/server/auth/session";
import { signUpFormVisible } from "@/server/auth/registration";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function SignUpPage() {
  if (await getSession()) redirect("/app");
  const open = await signUpFormVisible();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Crear cuenta</h1>
        <p className="mt-1 text-sm text-zinc-600">Después podrás dar de alta tu empresa.</p>
      </div>
      {open ? (
        <SignUpForm />
      ) : (
        <Alert tone="info">El registro de cuentas nuevas está cerrado en este momento.</Alert>
      )}
      <p className="text-center text-sm text-zinc-600">
        ¿Ya tienes cuenta?{" "}
        <Link href="/entrar" className="font-medium text-brand-700 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
