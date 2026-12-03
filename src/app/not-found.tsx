import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold">No encontrado</h1>
      <p className="mt-2 text-sm text-zinc-600">La página no existe o no tienes acceso a ella.</p>
      <Link href="/app" className="mt-6 text-sm font-medium text-brand-700 hover:underline">
        Ir al inicio
      </Link>
    </div>
  );
}
