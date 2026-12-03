/**
 * Foto del empleado, servida a través de la aplicación (no hay enlace público).
 * Se comprueba la sesión y se lee la ruta de la foto bajo RLS.
 */
import { getSession, type OrgSession } from "@/server/auth/session";
import { photoForDisplay } from "@/server/employees/files";
import { storage } from "@/server/storage";
import { kindFromName, MIME_BY_KIND, sniffKind } from "@/lib/files/rules";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(_req: Request, ctx: RouteContext<"/app/empleados/[id]/foto">) {
  const session = await getSession();
  if (!session || session.membership !== "active" || !session.org) {
    return new Response("No autorizado", { status: 401, headers: NO_STORE });
  }
  const { id } = await ctx.params;
  const path = await photoForDisplay(session as OrgSession, id);
  if (!path) return new Response("No encontrado", { status: 404, headers: NO_STORE });

  let bytes: Uint8Array;
  try {
    bytes = await storage().getBytes(path);
  } catch {
    return new Response("No disponible", { status: 404, headers: NO_STORE });
  }
  const kind = sniffKind(bytes);
  if (!kind || kind !== kindFromName(path) || kind === "pdf") {
    return new Response("No disponible", { status: 404, headers: NO_STORE });
  }
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": MIME_BY_KIND[kind],
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
    },
  });
}
