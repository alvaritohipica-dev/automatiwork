import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/session";
import { signOutAction } from "@/app/(auth)/actions";
import { CreateOrganizationForm } from "./create-organization-form";

export const metadata: Metadata = { title: "Crear empresa" };

export default async function CreateOrganizationPage() {
  const session = await requireSession();
  if (session.membership === "active") redirect("/app");
  if (session.membership === "suspended") redirect("/empresa-suspendida");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <p className="mb-8 text-xl font-bold tracking-tight text-brand-700">AUTOMATIWORK</p>
      <main className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold">Da de alta tu empresa</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Hola, {session.name}. Serás el gerente de la empresa y podrás gestionar a su personal.
        </p>
        <div className="mt-6">
          <CreateOrganizationForm />
        </div>
      </main>
      <form action={signOutAction} className="mt-6">
        <button type="submit" className="text-sm font-medium text-zinc-600 hover:underline">
          Salir
        </button>
      </form>
    </div>
  );
}
