/**
 * Arranque en Railway: con la única cuenta de base (superusuario, como la que
 * da Railway) se prepara todo y la aplicación recibe solo usuarios sin poder.
 */
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildAppEnv, prepareRailway, RailwaySetupError, type Env } from "../../db/railway";
import { APP_USER, AUTH_USER } from "../../db/roles";
import { assertSafeAuthConnection } from "../../src/server/auth/safety";
import { assertSafeConnection } from "../../src/server/db/safety";
import { createTestDatabase, type TestDatabase } from "./harness";

let db: TestDatabase;
let railwayOwnerUrl: string;
const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? "postgresql://postgres:postgres@localhost:5432/postgres";
const RAILWAY_ROLE = `aw_test_railway_${randomBytes(4).toString("hex")}`;

const BUCKET_VARS: Env = {
  ENDPOINT: "https://t3.storageapi.dev",
  BUCKET: "automatiwork-abc123",
  ACCESS_KEY_ID: "id-de-prueba",
  SECRET_ACCESS_KEY: "secreto-de-prueba",
  REGION: "auto",
};

function railwayEnv(extra: Env = {}): Env {
  return {
    RAILWAY_ENVIRONMENT_ID: "env-prueba",
    RAILWAY_PUBLIC_DOMAIN: "automatiwork-production.up.railway.app",
    DATABASE_URL: railwayOwnerUrl,
    PGPASSWORD: decodeURIComponent(new URL(railwayOwnerUrl).password),
    RESEND_API_KEY: "re_prueba",
    ...BUCKET_VARS,
    ...extra,
  };
}

beforeAll(async () => {
  db = await createTestDatabase();
  // Como en Railway: un superusuario con contraseña larga y aleatoria.
  const password = randomBytes(24).toString("base64url");
  await db.admin.unsafe(`create role ${RAILWAY_ROLE} login superuser password '${password}'`);
  const url = new URL(db.adminUrl);
  url.username = RAILWAY_ROLE;
  url.password = password;
  railwayOwnerUrl = url.toString();
});

afterAll(async () => {
  await db?.cleanup();
  const root = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  await root.unsafe(`drop role if exists ${APP_USER}`);
  await root.unsafe(`drop role if exists ${AUTH_USER}`);
  await root.unsafe(`drop role if exists ${RAILWAY_ROLE}`);
  await root.end();
});

describe("arranque en Railway", () => {
  it("prepara la base y da a la app solo usuarios seguros, sin la cuenta con todos los poderes", async () => {
    const input = railwayEnv();
    const ownerPassword = decodeURIComponent(new URL(railwayOwnerUrl).password);
    const { env } = await prepareRailway(input, () => {});

    for (const [name, value] of Object.entries(env)) {
      expect(value ?? "", `la variable ${name} no debe llevar la clave del propietario`).not.toContain(ownerPassword);
    }
    expect(env.PGPASSWORD).toBeUndefined();
    expect(new URL(env.DATABASE_URL!).username).toBe(APP_USER);
    expect(new URL(env.AUTH_DATABASE_URL!).username).toBe(AUTH_USER);
    expect(env.APP_URL).toBe("https://automatiwork-production.up.railway.app");
    expect(env.BETTER_AUTH_SECRET!.length).toBeGreaterThanOrEqual(32);
    expect(env.S3_ENDPOINT).toBe("https://t3.storageapi.dev");
    expect(env.S3_BUCKET).toBe("automatiwork-abc123");
    expect(env.BUCKET).toBeUndefined();
    expect(env.EMAIL_FROM).toContain("onboarding@resend.dev");

    const app = postgres(env.DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
    await expect(assertSafeConnection(app)).resolves.toBeUndefined();
    await app.end();
    const auth = new Pool({ connectionString: env.AUTH_DATABASE_URL!, max: 1 });
    await expect(assertSafeAuthConnection(auth)).resolves.toBeUndefined();
    await auth.end();
  });

  it("al volver a arrancar, mantiene las mismas claves (las sesiones siguen valiendo)", async () => {
    const a = await prepareRailway(railwayEnv(), () => {});
    const b = await prepareRailway(railwayEnv(), () => {});
    expect(b.env.BETTER_AUTH_SECRET).toBe(a.env.BETTER_AUTH_SECRET);
    expect(b.env.DATABASE_URL).toBe(a.env.DATABASE_URL);
  });

  it("la app no puede leer las claves guardadas", async () => {
    const { env } = await prepareRailway(railwayEnv(), () => {});
    const app = postgres(env.DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
    await expect(app`select value from app_meta.railway_secrets`).rejects.toThrow();
    await app.end();
    const auth = new Pool({ connectionString: env.AUTH_DATABASE_URL!, max: 1 });
    await expect(auth.query("select value from app_meta.railway_secrets")).rejects.toThrow();
    await auth.end();
  });

  it("nombra administrador a ADMIN_EMAIL solo cuando su cuenta existe y está confirmada", async () => {
    const email = "dueno@ejemplo.test";
    const { promoteAdmin } = await prepareRailway(railwayEnv({ ADMIN_EMAIL: "Dueno@Ejemplo.test" }), () => {});
    expect(await promoteAdmin()).toBe(false);

    const [user] = await db.admin<{ id: string }[]>`
      insert into auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (gen_random_uuid(), 'Dueño', ${email}, false, now(), now()) returning id`;
    expect(await promoteAdmin()).toBe(false);

    await db.admin`update auth."user" set "emailVerified" = true where id = ${user!.id}`;
    expect(await promoteAdmin()).toBe(true);
    const [profile] = await db.admin<{ platform_role: string | null }[]>`
      select platform_role from public.profiles where id = ${user!.id}`;
    expect(profile!.platform_role).toBe("superadmin");
  });

  it("explica qué falta si no hay dominio público o almacén", () => {
    const secrets = { appPassword: "a".repeat(30), authPassword: "b".repeat(30), authSecret: "c".repeat(40) };
    const base = railwayEnv();
    expect(() => buildAppEnv({ ...base, RAILWAY_PUBLIC_DOMAIN: undefined }, railwayOwnerUrl, secrets)).toThrow(
      RailwaySetupError,
    );
    expect(() => buildAppEnv({ ...base, BUCKET: undefined }, railwayOwnerUrl, secrets)).toThrow(/S3_BUCKET/);
  });

  it("acepta los nombres del preset de AWS de Railway", () => {
    const secrets = { appPassword: "a".repeat(30), authPassword: "b".repeat(30), authSecret: "c".repeat(40) };
    const env = buildAppEnv(
      {
        RAILWAY_PUBLIC_DOMAIN: "x.up.railway.app",
        AWS_ENDPOINT_URL: "https://t3.storageapi.dev",
        AWS_S3_BUCKET_NAME: "b-1",
        AWS_ACCESS_KEY_ID: "k",
        AWS_SECRET_ACCESS_KEY: "s",
        AWS_DEFAULT_REGION: "auto",
      },
      railwayOwnerUrl,
      secrets,
    );
    expect([env.S3_ENDPOINT, env.S3_BUCKET, env.S3_ACCESS_KEY_ID, env.S3_SECRET_ACCESS_KEY]).toEqual([
      "https://t3.storageapi.dev",
      "b-1",
      "k",
      "s",
    ]);
    expect(env.AWS_SECRET_ACCESS_KEY).toBeUndefined();
  });
});
