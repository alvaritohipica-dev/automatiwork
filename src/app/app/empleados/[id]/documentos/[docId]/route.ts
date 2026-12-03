/**
 * Descarga de un documento:
 *   1. Sesión válida y permiso.
 *   2. La ficha se lee BAJO RLS (otra empresa no la encuentra).
 *   3. Se redirige a un enlace firmado que caduca en 60 segundos.
 */
import { getSession } from "@/server/auth/session";
import { documentForDownload } from "@/server/employees/files";
import { storage } from "@/server/storage";
import { contentDisposition } from "@/lib/files/rules";
import type { OrgSession } from "@/server/auth/session";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(_req: Request, ctx: RouteContext<"/app/empleados/[id]/documentos/[docId]">) {
  const session = await getSession();
  if (!session || session.membership !== "active" || !session.org) {
    return new Response("No autorizado", { status: 401, headers: NO_STORE });
  }
  const { id, docId } = await ctx.params;
  const doc = await documentForDownload(session as OrgSession, id, docId);
  if (!doc) return new Response("No encontrado", { status: 404, headers: NO_STORE });

  const url = await storage().signedDownloadUrl(doc.storage_path, contentDisposition(doc.original_name), doc.mime_type);
  return new Response(null, { status: 302, headers: { ...NO_STORE, Location: url, "Referrer-Policy": "no-referrer" } });
}
