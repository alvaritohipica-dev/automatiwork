import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { getSession } from "@/server/auth/session";
import { signUpFormVisible } from "@/server/auth/registration";
import { safeNextPath } from "@/server/request";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

const NOTICES: Record<string, string> = {
  "correo-confirmado": "Correo confirmado. Ya puedes entrar.",
  "contrasena-cambiada": "Contraseña cambiada. Entra con la nueva.",
};

export default async function SignInPage({ searchParams }: PageProps<"/entrar">) {
  if (await getSession()) redirect("/app");
  const params = await searchParams;
  const notice = typeof params.aviso === "string" ? NOTICES[params.aviso] : undefined;
  const next = typeof params.next === "string" ? safeNextPath(params.next, "") : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Entrar</h1>
        <p className="mt-1 text-sm text-zinc-600">Accede a la gestión de personal de tu empresa.</p>
      </div>
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <SignInForm next={next || undefined} />
      {(await signUpFormVisible()) ? (
        <p className="text-center text-sm text-zinc-600">
          ¿No tienes cuenta?{" "}
          <Link href="/registro" className="font-medium text-brand-700 hover:underline">
            Crear una cuenta
          </Link>
        </p>
      ) : null}
    </div>
  );
}
