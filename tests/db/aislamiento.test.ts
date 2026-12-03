/**
 * Pruebas del cimiento de seguridad: una empresa no puede ver ni tocar datos de
 * otra, ni aunque compartan conexiones del pool, ni aunque algo falle a mitad.
 *
 * Usa dos tablas de PRUEBA (no son del producto) con el mismo patrón que
 * tendrán las tablas reales: organization_id + política RLS por pertenencia.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findTablesWithoutForcedRls } from "../../db/migrate";
import { applyMigrations } from "../../db/migrate";
import { assertSafeConnection, UnsafeConnectionError } from "../../src/server/db/safety";
import { InvalidUserContextError, runAsUser } from "../../src/server/db/user-context";
import { createTestDatabase, MIGRATIONS_DIR, type TestDatabase } from "./harness";

const ORG_A = randomUUID();
const ORG_B = randomUUID();
const USER_A = randomUUID();
const USER_B = randomUUID();
const STRANGER = randomUUID(); // usuario sin empresa

let db: TestDatabase;
let owner: postgres.Sql;
let app: postgres.Sql;

beforeAll(async () => {
  db = await createTestDatabase();
  owner = postgres(db.ownerUrl, { max: 1, onnotice: () => {} });
  app = postgres(db.appUrl, { max: 3, prepare: false, onnotice: () => {} });

  // Tablas creadas por el PROPIETARIO, como harán las migraciones reales.
  // Los datos se cargan antes de activar RLS (después ni el propietario podrá).
  await owner.unsafe(`
    create table public.prueba_miembros (
      organization_id uuid not null,
      user_id uuid not null,
      primary key (organization_id, user_id)
    );
    create table public.prueba_notas (
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null,
      texto text not null
    );
    insert into public.prueba_miembros values
      ('${ORG_A}', '${USER_A}'), ('${ORG_B}', '${USER_B}');
    insert into public.prueba_notas (organization_id, texto) values
      ('${ORG_A}', 'nota A1'), ('${ORG_A}', 'nota A2'), ('${ORG_B}', 'nota B1');

    alter table public.prueba_miembros enable row level security;
    alter table public.prueba_miembros force row level security;
    alter table public.prueba_notas enable row level security;
    alter table public.prueba_notas force row level security;

    create policy miembros_propios on public.prueba_miembros
      for select to aw_authenticated
      using (user_id = app.current_user_id());

    create policy notas_de_mi_empresa on public.prueba_notas
      for all to aw_authenticated
      using (organization_id in (
        select m.organization_id from public.prueba_miembros m
        where m.user_id = app.current_user_id()))
      with check (organization_id in (
        select m.organization_id from public.prueba_miembros m
        where m.user_id = app.current_user_id()));

    grant select on public.prueba_miembros to aw_authenticated;
    grant select, insert, update, delete on public.prueba_notas to aw_authenticated;
  `).simple();
});

afterAll(async () => {
  await app?.end({ timeout: 5 });
  await owner?.end({ timeout: 5 });
  await db?.cleanup();
});

const notasDe = (userId: string) =>
  runAsUser(app, userId, (tx) =>
    tx<{ organization_id: string; texto: string }[]>`
      select organization_id, texto from public.prueba_notas order by texto`,
  );

describe("aislamiento entre empresas", () => {
  it("cada usuario ve solo las notas de su empresa", async () => {
    const a = await notasDe(USER_A);
    const b = await notasDe(USER_B);
    expect(a.map((r) => r.texto)).toEqual(["nota A1", "nota A2"]);
    expect(b.map((r) => r.texto)).toEqual(["nota B1"]);
    expect(a.every((r) => r.organization_id === ORG_A)).toBe(true);
  });

  it("un usuario sin empresa no ve nada", async () => {
    expect(await notasDe(STRANGER)).toHaveLength(0);
  });

  it("no se puede insertar en otra empresa", async () => {
    await expect(
      runAsUser(app, USER_A, (tx) =>
        tx`insert into public.prueba_notas (organization_id, texto) values (${ORG_B}, 'intrusa')`,
      ),
    ).rejects.toMatchObject({ code: "42501" }); // violación de política RLS
  });

  it("no se puede modificar ni borrar datos de otra empresa (afecta a 0 filas)", async () => {
    const upd = await runAsUser(app, USER_A, (tx) =>
      tx`update public.prueba_notas set texto = 'hackeada' where organization_id = ${ORG_B}`,
    );
    const del = await runAsUser(app, USER_A, (tx) =>
      tx`delete from public.prueba_notas where organization_id = ${ORG_B}`,
    );
    expect(upd.count).toBe(0);
    expect(del.count).toBe(0);
    expect((await notasDe(USER_B)).map((r) => r.texto)).toEqual(["nota B1"]);
  });

  it("no se puede mover una nota propia a otra empresa", async () => {
    await expect(
      runAsUser(app, USER_A, (tx) =>
        tx`update public.prueba_notas set organization_id = ${ORG_B} where texto = 'nota A1'`,
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("contexto por petición y pool de conexiones", () => {
  it("sin contexto, el usuario de la aplicación no tiene acceso (falla cerrado)", async () => {
    await expect(app`select * from public.prueba_notas`).rejects.toMatchObject({ code: "42501" });
  });

  it("la identidad no sobrevive a la transacción en la conexión reutilizada", async () => {
    const single = postgres(db.appUrl, { max: 1, prepare: false, onnotice: () => {} });
    try {
      await runAsUser(single, USER_A, (tx) => tx`select 1`);
      const [after] = await single<{ uid: string | null; role: string }[]>`
        select nullif(current_setting('app.user_id', true), '') as uid, current_user as role`;
      expect(after.uid).toBeNull();
      expect(after.role).toBe(db.appRole);
    } finally {
      await single.end({ timeout: 5 });
    }
  });

  it("si la consulta falla, se deshace todo y la conexión queda limpia", async () => {
    const single = postgres(db.appUrl, { max: 1, prepare: false, onnotice: () => {} });
    try {
      await expect(
        runAsUser(single, USER_A, async (tx) => {
          await tx`insert into public.prueba_notas (organization_id, texto) values (${ORG_A}, 'temporal')`;
          throw new Error("fallo a mitad");
        }),
      ).rejects.toThrow("fallo a mitad");
      const [after] = await single<{ uid: string | null }[]>`
        select nullif(current_setting('app.user_id', true), '') as uid`;
      expect(after.uid).toBeNull();
      expect((await notasDe(USER_A)).map((r) => r.texto)).not.toContain("temporal");
    } finally {
      await single.end({ timeout: 5 });
    }
  });

  it("200 peticiones simultáneas de dos empresas nunca se mezclan", async () => {
    const jobs = Array.from({ length: 200 }, (_, i) => {
      const user = i % 2 === 0 ? USER_A : USER_B;
      const org = i % 2 === 0 ? ORG_A : ORG_B;
      return runAsUser(app, user, async (tx) => {
        await tx`select pg_sleep(${Math.random() * 0.005})`;
        const rows = await tx<{ organization_id: string }[]>`
          select organization_id from public.prueba_notas`;
        return rows.every((r) => r.organization_id === org) && rows.length > 0;
      });
    });
    const results = await Promise.all(jobs);
    expect(results.every(Boolean)).toBe(true);
  });

  it("rechaza identificadores de usuario que no son UUID", async () => {
    for (const bad of ["", "abc", "1; drop table x", `${USER_A}'--`]) {
      await expect(runAsUser(app, bad, (tx) => tx`select 1`)).rejects.toBeInstanceOf(
        InvalidUserContextError,
      );
    }
  });

  it("el usuario de la aplicación no puede cambiarse al propietario ni a superusuario", async () => {
    await expect(app.unsafe(`set role ${db.ownerRole}`)).rejects.toMatchObject({ code: "42501" });
    await expect(app.unsafe(`set role postgres`)).rejects.toMatchObject({ code: "42501" });
  });
});

describe("protecciones de la propia base", () => {
  it("con RLS forzada, ni el propietario de la tabla ve los datos", async () => {
    const rows = await owner`select * from public.prueba_notas`;
    expect(rows).toHaveLength(0);
  });

  it("todas las tablas de negocio tienen RLS activada y forzada", async () => {
    expect(await findTablesWithoutForcedRls(owner)).toEqual([]);
  });

  it("el usuario de la aplicación no puede crear tablas", async () => {
    await expect(app`create table public.colada (x int)`).rejects.toMatchObject({ code: "42501" });
  });

  it("aplicar las migraciones dos veces no cambia nada", async () => {
    const r = await applyMigrations(db.ownerUrl, MIGRATIONS_DIR);
    expect(r.applied).toEqual([]);
  });

  it("una tabla nueva sin RLS forzada hace fallar las migraciones", async () => {
    await owner`create table public.olvidada (x int)`;
    try {
      await expect(applyMigrations(db.ownerUrl, MIGRATIONS_DIR)).rejects.toThrow(/public\.olvidada/);
    } finally {
      await owner`drop table public.olvidada`;
    }
  });
});

describe("comprobación del usuario de conexión al arrancar", () => {
  it("acepta el usuario de la aplicación", async () => {
    await expect(assertSafeConnection(app)).resolves.toBeUndefined();
  });

  it("rechaza al propietario de la base", async () => {
    await expect(assertSafeConnection(owner)).rejects.toBeInstanceOf(UnsafeConnectionError);
  });

  it("rechaza a un superusuario", async () => {
    await expect(assertSafeConnection(db.admin)).rejects.toBeInstanceOf(UnsafeConnectionError);
  });

  it("rechaza un usuario que hereda permisos sin cambiar de rol", async () => {
    const role = `aw_test_inherit_${randomUUID().slice(0, 8)}`;
    await db.admin.unsafe(`create role ${role} login password 'x1234567' inherit`);
    await db.admin.unsafe(`grant aw_authenticated to ${role}`);
    const url = new URL(db.appUrl);
    url.username = role;
    url.password = "x1234567";
    const leaky = postgres(url.toString(), { max: 1, onnotice: () => {} });
    try {
      await expect(assertSafeConnection(leaky)).rejects.toBeInstanceOf(UnsafeConnectionError);
    } finally {
      await leaky.end({ timeout: 5 });
      await db.admin.unsafe(`drop role ${role}`);
    }
  });
});
