/**
 * Barrera rápida de rutas privadas: si no hay cookie de sesión, a /entrar.
 * Es solo una primera criba: CADA página y acción vuelve a comprobar la sesión
 * de verdad en el servidor (src/server/auth/session.ts).
 */
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PRIVATE_PREFIXES = ["/app", "/admin", "/crear-empresa", "/empresa-suspendida"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPrivate = PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!isPrivate) return NextResponse.next();

  if (!getSessionCookie(request, { cookiePrefix: "aw" })) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  // Páginas con datos personales: que ningún navegador ni proxy las guarde.
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  matcher: ["/app/:path*", "/admin/:path*", "/crear-empresa/:path*", "/empresa-suspendida/:path*"],
};
