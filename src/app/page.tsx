import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { getSession } from "@/server/auth/session";
import { signUpFormVisible } from "@/server/auth/registration";

export default async function HomePage() {
  if (await getSession()) redirect("/app");
  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <p className="text-sm font-bold tracking-tight text-brand-700">AUTOMATIWORK</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">La gestión del personal de tu empresa, en un solo sitio.</h1>
        <p className="mt-4 max-w-2xl text-base text-zinc-600">
          Fichas de empleados, contratos y documentos guardados de forma privada. Cada empresa ve solo sus datos.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/entrar">Entrar</ButtonLink>
          {(await signUpFormVisible()) ? (
            <ButtonLink href="/registro" variant="secondary">
              Crear una cuenta
            </ButtonLink>
          ) : null}
        </div>
      </main>
      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap gap-4 px-4 py-4 text-sm text-zinc-600 sm:px-6">
          <a href="/legal/condiciones" className="hover:underline">
            Condiciones de uso
          </a>
          <a href="/legal/privacidad" className="hover:underline">
            Privacidad
          </a>
        </div>
      </footer>
    </div>
  );
}
