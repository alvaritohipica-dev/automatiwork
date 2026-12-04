/**
 * Ajusta una cadena de conexión de PostgreSQL (por ejemplo, la que da Neon)
 * para usarla con seguridad desde nuestras librerías:
 *
 *  - Quita `channel_binding`: es una opción de libpq que la librería `postgres`
 *    reenvía al servidor como si fuera un parámetro y la conexión falla.
 *  - Convierte `sslmode=require|prefer|allow|verify-ca` en `verify-full` cuando
 *    el servidor no es local. Con `require`, la librería cifra pero NO comprueba
 *    el certificado, y alguien en medio podría hacerse pasar por la base.
 *
 * No registra ni devuelve nada más que la cadena ajustada.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const WEAK_SSL_MODES = new Set(["require", "prefer", "allow", "verify-ca"]);

export function normalizePostgresUrl(raw: string): string {
  const url = new URL(raw);
  url.searchParams.delete("channel_binding");
  const mode = url.searchParams.get("sslmode");
  if (mode && WEAK_SSL_MODES.has(mode) && !LOCAL_HOSTS.has(url.hostname)) {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}
