/**
 * Better Auth contra el esquema real, con el usuario de base restringido.
 */
import { Pool } from "pg";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAuth, type Auth, type AuthMailer } from "../../src/server/auth/options";
import { hitRateLimit, rateKey } from "../../src/server/auth/rate-limit";
import { assertSafeAuthConnection, UnsafeAuthConnectionError } from "../../src/server/auth/safety";
import { runAsUser } from "../../src/server/db/user-context";
import { createTestDatabase, type TestDatabase } from "./harness";

let db: TestDatabase;
let pool: Pool;
let app: postgres.Sql;
let owner: postgres.Sql;
let auth: Auth;
const sent: { kind: string; to: string; link: string }[] = [];

const mailer: AuthMailer = {
  sendVerification: async (to, link) => void sent.push({ kind: "verify", to, link }),
  sendPasswordReset: async (to, link) => void sent.push({ kind: "reset", to, link }),
  sendSignUpAttemptOnExisting: async (to, link) => void sent.push({ kind: "existing", to, link }),
};

const tokenFrom = (link: string) => new URL(link).searchParams.get("token")!;
const PASSWORD = "frase-de-prueba-segura";

beforeAll(async () => {
  db = await createTestDatabase();
  pool = new Pool({ connectionString: db.authUrl, max: 3 });
  app = postgres(db.appUrl, { max: 2, prepare: false, onnotice: () => {} });
  owner = postgres(db.ownerUrl, { max: 1, onnotice: () => {} });
  auth = createAuth({
    pool,
    appUrl: "http://localhost:3000",
    secret: "secreto-de-pruebas-0123456789abcdefghij",
    canSignUp: (email) => !email.startsWith("bloqueado"),
    secureCookies: false,
    mailer,
    isAccountActive: async (userId) => {
      const { rows } = await pool.query<{ ok: boolean }>("select app.account_is_active($1) as ok", [userId]);
      return rows[0]?.ok === true;
    },
  });
});

afterAll(async () => {
  await pool?.end();
  await app?.end({ timeout: 5 });
  await owner?.end({ timeout: 5 });
  await db?.cleanup();
});

async function registerAndVerify(email: string) {
  await auth.api.signUpEmail({ body: { name: "Persona Prueba", email, password: PASSWORD } });
  const mail = sent.findLast((m) => m.kind === "verify" && m.to === email)!;
  expect(mail.link.startsWith("http://localhost:3000/confirmar-correo?token=")).toBe(true);
  await auth.api.verifyEmail({ query: { token: tokenFrom(mail.link) } });
}

describe("Better Auth con el esquema real", () => {
  it("el usuario de autenticación pasa la comprobación de seguridad", async () => {
    await expect(assertSafeAuthConnection(pool)).resolves.toBeUndefined();
  });

  it("rechaza conectar Better Auth con el usuario de la aplicación o el propietario", async () => {
    for (const url of [db.appUrl, db.ownerUrl]) {
      const p = new Pool({ connectionString: url, max: 1 });
      await expect(assertSafeAuthConnection(p)).rejects.toBeInstanceOf(UnsafeAuthConnectionError);
      await p.end();
    }
  });

  it("registro → confirmación → entrada, con perfil creado y mismo id", async () => {
    const email = "ana@ejemplo.test";
    await registerAndVerify(email);
    const res = await auth.api.signInEmail({ body: { email, password: PASSWORD } });
    expect(res.user.email).toBe(email);
    const rows = await runAsUser(app, res.user.id, (tx) => tx`select id from public.profiles`);
    expect(rows).toEqual([{ id: res.user.id }]);
  });

  it("no deja entrar sin confirmar el correo", async () => {
    const email = "sinconfirmar@ejemplo.test";
    await auth.api.signUpEmail({ body: { name: "Sin Confirmar", email, password: PASSWORD } });
    await expect(auth.api.signInEmail({ body: { email, password: PASSWORD } })).rejects.toMatchObject({
      body: { code: "EMAIL_NOT_VERIFIED" },
    });
  });

  it("registrarse con un correo existente no lo revela y avisa al dueño", async () => {
    const email = "existente@ejemplo.test";
    await registerAndVerify(email);
    await expect(auth.api.signUpEmail({ body: { name: "Otra", email, password: "otra-frase-cualquiera" } })).resolves.toBeTruthy();
    expect(sent.some((m) => m.kind === "existing" && m.to === email)).toBe(true);
  });

  it("si el registro no está permitido para ese correo, no se crea la cuenta ni se envía nada", async () => {
    const email = "bloqueado@ejemplo.test";
    const before = sent.length;
    // Better Auth puede responder con un "éxito" ficticio (no revela nada) o con error.
    await auth.api.signUpEmail({ body: { name: "Nadie", email, password: PASSWORD } }).catch(() => null);
    const { rows } = await pool.query(`select 1 from "user" where email = $1`, [email]);
    expect(rows).toHaveLength(0);
    expect(sent.length).toBe(before);
  });

  it("guarda la contraseña cifrada, nunca en claro", async () => {
    const { rows } = await pool.query<{ password: string }>(`select password from account where password is not null limit 5`);
    for (const r of rows) expect(r.password).not.toContain(PASSWORD);
  });

  it("una cuenta suspendida no puede iniciar sesión", async () => {
    const email = "suspendida@ejemplo.test";
    await registerAndVerify(email);
    await owner`select app.set_account_status(${email}, 'suspended')`;
    await expect(auth.api.signInEmail({ body: { email, password: PASSWORD } })).rejects.toMatchObject({
      body: { code: "ACCOUNT_SUSPENDED" },
    });
  });

  it("restablecer contraseña: el enlace es nuestro, sirve una vez y cierra sesiones", async () => {
    const email = "olvido@ejemplo.test";
    await registerAndVerify(email);
    const login = await auth.api.signInEmail({ body: { email, password: PASSWORD } });
    await auth.api.requestPasswordReset({ body: { email, redirectTo: "http://localhost:3000/restablecer-contrasena" } });
    const mail = sent.findLast((m) => m.kind === "reset" && m.to === email)!;
    expect(mail.link.startsWith("http://localhost:3000/restablecer-contrasena?token=")).toBe(true);
    const token = tokenFrom(mail.link);

    await auth.api.resetPassword({ body: { token, newPassword: "nueva-frase-segura-1" } });
    await expect(auth.api.resetPassword({ body: { token, newPassword: "otra-mas-segura-22" } })).rejects.toBeTruthy();
    const { rows } = await pool.query(`select 1 from session where "userId" = $1`, [login.user.id]);
    expect(rows).toHaveLength(0);
    await expect(auth.api.signInEmail({ body: { email, password: PASSWORD } })).rejects.toBeTruthy();
    await expect(auth.api.signInEmail({ body: { email, password: "nueva-frase-segura-1" } })).resolves.toBeTruthy();
  });

  it("pedir restablecimiento de un correo inexistente no envía nada y no falla", async () => {
    const before = sent.length;
    await auth.api.requestPasswordReset({ body: { email: "nadie@ejemplo.test", redirectTo: "http://localhost:3000/x" } });
    expect(sent.length).toBe(before);
  });
});

describe("límite de intentos", () => {
  it("permite hasta el máximo y luego bloquea; la ventana se reinicia", async () => {
    const key = rateKey("secreto", "prueba", "1.2.3.4");
    const rule = { windowSeconds: 60, max: 3 };
    const t0 = 1_000_000_000_000;
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await hitRateLimit(pool, key, rule, t0 + i));
    expect(results).toEqual([true, true, true, false]);
    expect(await hitRateLimit(pool, key, rule, t0 + 61_000)).toBe(true);
  });

  it("no guarda la IP ni el correo en claro", async () => {
    await hitRateLimit(pool, rateKey("secreto", "login", "persona@ejemplo.test"), { windowSeconds: 60, max: 5 });
    const { rows } = await pool.query<{ key: string }>(`select key from "rateLimit"`);
    expect(rows.some((r) => r.key.includes("@") || r.key.includes("1.2.3.4"))).toBe(false);
  });
});
