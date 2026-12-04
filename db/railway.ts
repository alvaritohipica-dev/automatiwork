/**
 * Preparación automática en Railway (la usa scripts/arrancar.ts al arrancar).
 *
 * Railway da UNA sola cuenta de base de datos, con todos los poderes
 * (`DATABASE_URL`, referencia al servicio Postgres). Con ella, al arrancar:
 *
 *   1. Se instalan o actualizan las tablas (migraciones).
 *   2. Se generan, la primera vez, las contraseñas de los usuarios de la app y
 *      el secreto de sesiones, y se guardan en `app_meta.railway_secrets`
 *      (solo el propietario puede leerla).
 *   3. Se crean o actualizan automatiwork_app y automatiwork_auth, y se
 *      comprueba que son seguros.
 *   4. Se prepara el entorno de la aplicación: con los usuarios SIN privilegios,
 *      y SIN la cuenta con todos los poderes.
 *
 * La aplicación nunca recibe la cuenta con todos los poderes.
 */
import { randomBytes } from "node:crypto";
import path from "node:path";
import postgres from "postgres";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";
import { applyMigrations } from "./migrate.ts";
import { APP_USER, AUTH_USER, ensureAppRoles, urlForRole, verifyAppRoles } from "./roles.ts";

export type Env = Record<string, string | undefined>;

export class RailwaySetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RailwaySetupError";
  }
}

/** Nombres que usan Railway (sus variables y sus "presets") para el almacén. */
const S3_ALIASES = {
  S3_ENDPOINT: ["S3_ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL", "ENDPOINT"],
  S3_BUCKET: ["S3_BUCKET", "AWS_S3_BUCKET_NAME", "AWS_BUCKET_NAME", "S3_BUCKET_NAME", "BUCKET"],
  S3_ACCESS_KEY_ID: ["S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID", "ACCESS_KEY_ID"],
  S3_SECRET_ACCESS_KEY: ["S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY", "SECRET_ACCESS_KEY"],
  S3_REGION: ["S3_REGION", "AWS_DEFAULT_REGION", "AWS_REGION", "REGION"],
} as const;

/** Variables que nunca deben llegar a la aplicación. */
const OWNER_VARIABLES = [
  "DATABASE_URL_MIGRATIONS",
  "DATABASE_PUBLIC_URL",
  "PGHOST",
  "PGPORT",
  "PGUSER",
  "PGPASSWORD",
  "PGDATABASE",
  "POSTGRES_PASSWORD",
  "POSTGRES_USER",
  "POSTGRES_DB",
];

const DEFAULT_EMAIL_FROM = "AUTOMATIWORK <onboarding@resend.dev>";

const first = (env: Env, names: readonly string[]) =>
  names.map((n) => env[n]?.trim()).find((v): v is string => !!v);

export type GeneratedSecrets = { appPassword: string; authPassword: string; authSecret: string };

/**
 * Construye el entorno de la aplicación a partir del de Railway.
 * Función pura: no se conecta a nada (se prueba aparte).
 */
export function buildAppEnv(input: Env, ownerUrl: string, secrets: GeneratedSecrets): Env {
  const out: Env = { ...input };
  const ownerPassword = decodeURIComponent(new URL(ownerUrl).password);

  // Fuera todo lo que lleve la cuenta con todos los poderes.
  for (const name of OWNER_VARIABLES) delete out[name];
  for (const [name, value] of Object.entries(out)) {
    // (Con una contraseña muy corta esto borraría variables ajenas; las de Railway son largas.)
    if (ownerPassword.length >= 12 && value?.includes(ownerPassword)) delete out[name];
  }

  out.DATABASE_URL = urlForRole(ownerUrl, APP_USER, secrets.appPassword);
  out.AUTH_DATABASE_URL = urlForRole(ownerUrl, AUTH_USER, secrets.authPassword);
  out.BETTER_AUTH_SECRET = input.BETTER_AUTH_SECRET?.trim() || secrets.authSecret;

  const appUrl = input.APP_URL?.trim() || (input.RAILWAY_PUBLIC_DOMAIN ? `https://${input.RAILWAY_PUBLIC_DOMAIN}` : "");
  if (!appUrl) {
    throw new RailwaySetupError(
      "La aplicación no tiene dirección pública. En Railway: servicio de la app → Settings → Networking → Generate Domain.",
    );
  }
  out.APP_URL = appUrl;

  // Almacén de archivos: se aceptan los nombres de Railway y se pasan a S3_*.
  const missing: string[] = [];
  for (const [target, aliases] of Object.entries(S3_ALIASES)) {
    const value = first(input, aliases);
    for (const alias of aliases) delete out[alias];
    if (value) out[target] = value;
    else if (target !== "S3_REGION") missing.push(target);
  }
  out.S3_REGION ??= "auto";
  if (missing.length > 0) {
    throw new RailwaySetupError(
      `Faltan los datos del almacén de archivos (${missing.join(", ")}). En Railway: Bucket → Credentials → conecta sus variables al servicio de la app.`,
    );
  }

  out.EMAIL_FROM = input.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  out.NODE_ENV = "production";
  return out;
}

async function loadOrCreateSecrets(owner: postgres.Sql): Promise<GeneratedSecrets> {
  await owner`create schema if not exists app_meta`;
  await owner`revoke all on schema app_meta from public`;
  await owner`
    create table if not exists app_meta.railway_secrets (
      name text primary key,
      value text not null,
      created_at timestamptz not null default now()
    )`;
  await owner`revoke all on app_meta.railway_secrets from public`;
  const wanted = ["app_db_password", "auth_db_password", "better_auth_secret"] as const;
  for (const name of wanted) {
    const value = randomBytes(32).toString("base64url");
    await owner`insert into app_meta.railway_secrets (name, value) values (${name}, ${value}) on conflict (name) do nothing`;
  }
  const rows = await owner<{ name: string; value: string }[]>`
    select name, value from app_meta.railway_secrets where name in ${owner([...wanted])}`;
  const get = (n: string) => rows.find((r) => r.name === n)!.value;
  return {
    appPassword: get("app_db_password"),
    authPassword: get("auth_db_password"),
    authSecret: get("better_auth_secret"),
  };
}

export type RailwaySetup = {
  env: Env;
  /** Intenta nombrar administrador a ADMIN_EMAIL. true cuando ya lo es (o no hay ADMIN_EMAIL). */
  promoteAdmin: () => Promise<boolean>;
};

export async function prepareRailway(input: Env, log: (msg: string) => void): Promise<RailwaySetup> {
  const ownerUrl = input.DATABASE_URL_MIGRATIONS?.trim() || input.DATABASE_URL?.trim();
  if (!ownerUrl) {
    throw new RailwaySetupError(
      "Falta la base de datos. En Railway: servicio de la app → Variables → añade la referencia DATABASE_URL de Postgres.",
    );
  }
  if (new URL(ownerUrl).username === APP_USER) {
    throw new RailwaySetupError("DATABASE_URL debe ser la referencia de Postgres de Railway, no el usuario de la app.");
  }

  log("Base de datos: instalando o actualizando tablas…");
  const { applied } = await applyMigrations(ownerUrl, path.join(import.meta.dirname, "migrations"));
  log(`Base de datos: ${applied.length} cambios nuevos aplicados.`);

  const owner = postgres(normalizePostgresUrl(ownerUrl), { max: 1, onnotice: () => {} });
  let secrets: GeneratedSecrets;
  try {
    secrets = await loadOrCreateSecrets(owner);
    await ensureAppRoles(owner, secrets.appPassword, secrets.authPassword);
  } finally {
    await owner.end({ timeout: 5 });
  }
  await verifyAppRoles(ownerUrl, secrets.appPassword, secrets.authPassword);
  log("Base de datos: usuarios de la aplicación comprobados.");

  const env = buildAppEnv(input, ownerUrl, secrets);
  const adminEmail = input.ADMIN_EMAIL?.trim().toLowerCase();

  const promoteAdmin = async () => {
    if (!adminEmail) return true;
    const sql = postgres(normalizePostgresUrl(ownerUrl), { max: 1, onnotice: () => {} });
    try {
      const [row] = await sql<{ verified: boolean; superadmin: boolean }[]>`
        select u."emailVerified" as verified, p.platform_role = 'superadmin' as superadmin
          from auth."user" u join public.profiles p on p.id = u.id
         where lower(u.email) = ${adminEmail}`;
      if (!row || !row.verified) return false;
      if (!row.superadmin) {
        await sql`select app.set_superadmin(${adminEmail}, true)`;
        log("Administrador de la plataforma: listo.");
      }
      return true;
    } finally {
      await sql.end({ timeout: 5 });
    }
  };

  return { env, promoteAdmin };
}
