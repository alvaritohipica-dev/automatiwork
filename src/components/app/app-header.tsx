import Link from "next/link";
import { signOutAction } from "@/app/(auth)/actions";
import { NavLinks, type NavItem } from "./nav-links";

export function AppHeader({
  title,
  subtitle,
  items,
  extraLink,
}: {
  title: string;
  subtitle?: string;
  items: NavItem[];
  extraLink?: { href: string; label: string };
}) {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <Link href="/app" className="text-sm font-bold tracking-tight text-brand-700">
              AUTOMATIWORK
            </Link>
            <p className="truncate text-sm text-zinc-700" title={title}>
              {title}
              {subtitle ? <span className="text-zinc-500"> · {subtitle}</span> : null}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {extraLink ? (
              <Link href={extraLink.href} className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100">
                {extraLink.label}
              </Link>
            ) : null}
            <form action={signOutAction}>
              <button type="submit" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100">
                Salir
              </button>
            </form>
          </div>
        </div>
        <div className="pb-2">
          <NavLinks items={items} />
        </div>
      </div>
    </header>
  );
}
