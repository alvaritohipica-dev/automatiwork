import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/(auth)/actions";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Acceso suspendido" };

export default async function SuspendedPage() {
  const session = await requireSession();
  if (session.membership === "active") redirect("/app");
  if (session.membership === "none") redirect("/crear-empresa");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <main className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold">Acceso suspendido</h1>
        <p className="mt-2 text-sm text-zinc-600">
          El acceso de tu empresa (o tu acceso a ella) está suspendido. Mientras tanto no se pueden ver ni modificar sus datos. Escribe al
          soporte de AUTOMATIWORK para más información.
        </p>
        <form action={signOutAction} className="mt-6">
          <button type="submit" className="rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-800">
            Salir
          </button>
        </form>
      </main>
    </div>
  );
}
