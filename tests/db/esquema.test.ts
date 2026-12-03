/**
 * Pruebas del esquema real: cuentas, empresas, empleados, documentos,
 * auditoría y panel de plataforma. Cada prueba se ejecuta como la aplicación
 * (usuario sin privilegios + identidad por transacción).
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAsUser, type Tx } from "../../src/server/db/user-context";
import { createTestDatabase, type TestDatabase } from "./harness";

let db: TestDatabase;
let app: postgres.Sql;
let authSql: postgres.Sql;
let owner: postgres.Sql;

async function createAccount(opts: { verified?: boolean; name?: string } = {}) {
  const email = `u-${randomUUID()}@ejemplo.es`;
  const [row] = await authSql<{ id: string }[]>`
    insert into "user" (name, email, "emailVerified")
    values (${opts.name ?? "Persona Prueba"}, ${email}, ${opts.verified ?? true})
    returning id`;
  return { id: row.id, email };
}

const as = <T>(userId: string, fn: (tx: Tx) => Promise<T>) => runAsUser(app, userId, fn);

async function createCompany(name = "Empresa Prueba SL") {
  const user = await createAccount();
  const [{ org }] = await as(user.id, (tx) =>
    tx<{ org: string }[]>`select app.register_organization(${name}, ${null}) as org`,
  );
  return { user, org };
}

const baseEmployee = (overrides: Record<string, unknown> = {}) => ({
  first_name: "José",
  last_name: "García López",
  document_type: "dni",
  document_number: "12345678Z",
  contract_type: "indefinido",
  hire_date: "2024-01-15",
  ...overrides,
});

async function insertEmployee(userId: string, overrides: Record<string, unknown> = {}) {
  const data = baseEmployee(overrides);
  const [row] = await as(userId, (tx) =>
    tx<{ id: string; organization_id: string; created_by: string }[]>`
      insert into public.employees ${tx(data)} returning id, organization_id, created_by`,
  );
  return row;
}

beforeAll(async () => {
  db = await createTestDatabase();
  app = postgres(db.appUrl, { max: 3, prepare: false, onnotice: () => {} });
  authSql = postgres(db.authUrl, { max: 2, prepare: false, onnotice: () => {} });
  owner = postgres(db.ownerUrl, { max: 1, onnotice: () => {} });
});

afterAll(async () => {
  await app?.end({ timeout: 5 });
  await authSql?.end({ timeout: 5 });
  await owner?.end({ timeout: 5 });
  await db?.cleanup();
});

describe("cuentas y perfiles", () => {
  it("al crear una cuenta se crea su perfil con el mismo id", async () => {
    const u = await createAccount({ name: "Ana Ruiz" });
    const rows = await as(u.id, (tx) => tx`select id, full_name, status from public.profiles`);
    expect(rows).toEqual([{ id: u.id, full_name: "Ana Ruiz", status: "active" }]);
  });

  it("el servicio de autenticación no puede leer datos de negocio", async () => {
    await expect(authSql`select * from public.profiles`).rejects.toMatchObject({ code: "42501" });
    await expect(authSql`select * from public.employees`).rejects.toMatchObject({ code: "42501" });
  });

  it("la aplicación no puede leer las tablas de autenticación", async () => {
    const u = await createAccount();
    await expect(as(u.id, (tx) => tx`select * from auth."user"`)).rejects.toMatchObject({ code: "42501" });
    await expect(as(u.id, (tx) => tx`select * from auth."account"`)).rejects.toMatchObject({ code: "42501" });
  });

  it("account_is_active refleja la suspensión, y suspender cierra sus sesiones", async () => {
    const u = await createAccount();
    await authSql`insert into "session" ("expiresAt", token, "updatedAt", "userId")
                  values (now() + interval '1 hour', ${randomUUID()}, now(), ${u.id})`;
    const [before] = await authSql`select app.account_is_active(${u.id}) as ok`;
    expect(before.ok).toBe(true);
    await owner`select app.set_account_status(${u.email}, 'suspended')`;
    const [after] = await authSql`select app.account_is_active(${u.id}) as ok`;
    expect(after.ok).toBe(false);
    const sessions = await authSql`select 1 from "session" where "userId" = ${u.id}`;
    expect(sessions).toHaveLength(0);
  });

  it("un usuario no puede hacerse superadmin ni cambiar su estado", async () => {
    const u = await createAccount();
    await expect(
      as(u.id, (tx) => tx`update public.profiles set platform_role = 'superadmin' where id = ${u.id}`),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      as(u.id, (tx) => tx`select app.set_superadmin(${u.email}, true)`),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("alta de empresa", () => {
  it("crea la empresa y deja al usuario como gerente", async () => {
    const { user, org } = await createCompany("Talleres Norte SL");
    const rows = await as(user.id, (tx) =>
      tx`select o.name, m.role from public.organizations o join public.memberships m on m.organization_id = o.id`,
    );
    expect(rows).toEqual([{ name: "Talleres Norte SL", role: "gerente" }]);
    const [ctx] = await as(user.id, (tx) => tx`select app.current_org_id() as org, app.is_manager() as manager`);
    expect(ctx).toEqual({ org, manager: true });
  });

  it("exige el correo confirmado", async () => {
    const u = await createAccount({ verified: false });
    await expect(
      as(u.id, (tx) => tx`select app.register_organization('Sin Confirmar SL', null)`),
    ).rejects.toMatchObject({ code: "42501", message: "account_not_ready" });
  });

  it("no permite crear una segunda empresa", async () => {
    const { user } = await createCompany();
    await expect(
      as(user.id, (tx) => tx`select app.register_organization('Otra SL', null)`),
    ).rejects.toMatchObject({ message: "already_member" });
  });

  it("valida el nombre por restricción con nombre propio", async () => {
    const u = await createAccount();
    await expect(
      as(u.id, (tx) => tx`select app.register_organization(' ', null)`),
    ).rejects.toMatchObject({ code: "23514", constraint_name: "organizations_name_check" });
  });

  it("el gerente edita nombre y CIF, pero no el estado de su empresa", async () => {
    const { user, org } = await createCompany();
    await as(user.id, (tx) => tx`update public.organizations set name = 'Nuevo Nombre SL' where id = ${org}`);
    await expect(
      as(user.id, (tx) => tx`update public.organizations set status = 'active' where id = ${org}`),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("empleados: aislamiento entre empresas", () => {
  it("la empresa se toma de la sesión y la autoría no se puede falsificar", async () => {
    const { user, org } = await createCompany();
    const other = await createAccount();
    const row = await insertEmployee(user.id, { created_by: other.id });
    expect(row.organization_id).toBe(org);
    expect(row.created_by).toBe(user.id);
  });

  it("no se puede crear un empleado en otra empresa", async () => {
    const a = await createCompany();
    const b = await createCompany();
    await expect(insertEmployee(a.user.id, { organization_id: b.org })).rejects.toMatchObject({ code: "42501" });
  });

  it("cada empresa solo ve, modifica y borra sus empleados", async () => {
    const a = await createCompany();
    const b = await createCompany();
    const empA = await insertEmployee(a.user.id);
    const empB = await insertEmployee(b.user.id); // mismo DNI en otra empresa: permitido

    const seenByB = await as(b.user.id, (tx) => tx<{ id: string }[]>`select id from public.employees`);
    expect(seenByB.map((r) => r.id)).toEqual([empB.id]);

    const upd = await as(b.user.id, (tx) => tx`update public.employees set notes = 'x' where id = ${empA.id}`);
    const del = await as(b.user.id, (tx) => tx`delete from public.employees where id = ${empA.id}`);
    expect(upd.count).toBe(0);
    expect(del.count).toBe(0);
    const stillThere = await as(a.user.id, (tx) => tx`select 1 from public.employees where id = ${empA.id}`);
    expect(stillThere).toHaveLength(1);
  });

  it("no se puede mover un empleado a otra empresa", async () => {
    const a = await createCompany();
    const b = await createCompany();
    const emp = await insertEmployee(a.user.id);
    await expect(
      as(a.user.id, (tx) => tx`update public.employees set organization_id = ${b.org} where id = ${emp.id}`),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("un usuario sin empresa no ve ni crea empleados", async () => {
    const lonely = await createAccount();
    await expect(insertEmployee(lonely.id)).rejects.toMatchObject({ code: "42501" }); // sin empresa: la política lo rechaza
    const rows = await as(lonely.id, (tx) => tx`select 1 from public.employees`);
    expect(rows).toHaveLength(0);
  });
});

describe("empleados: validaciones de la base", () => {
  it("rechaza un DNI con letra incorrecta", async () => {
    const { user } = await createCompany();
    await expect(insertEmployee(user.id, { document_number: "12345678A" })).rejects.toMatchObject({
      constraint_name: "employees_document_number_check",
    });
  });

  it("acepta NIE válidos y rechaza documentos duplicados en la misma empresa", async () => {
    const { user } = await createCompany();
    await insertEmployee(user.id, { document_type: "nie", document_number: "X1234567L" });
    await expect(
      insertEmployee(user.id, { document_type: "nie", document_number: "X1234567L" }),
    ).rejects.toMatchObject({ constraint_name: "employees_document_unique" });
  });

  it("rechaza fecha de fin anterior al alta", async () => {
    const { user } = await createCompany();
    await expect(insertEmployee(user.id, { end_date: "2023-01-01" })).rejects.toMatchObject({
      constraint_name: "employees_dates_check",
    });
  });

  it("la búsqueda ignora tildes y mayúsculas", async () => {
    const { user } = await createCompany();
    await insertEmployee(user.id, { first_name: "Íñigo", last_name: "Muñoz" });
    const rows = await as(user.id, (tx) =>
      tx`select first_name from public.employees
         where search_text like '%' || app.normalize_search(${"INIGO munoz"}) || '%'`,
    );
    expect(rows).toEqual([{ first_name: "Íñigo" }]);
  });
});

describe("documentos", () => {
  it("la ruta del archivo debe estar dentro de la carpeta de su empresa y empleado", async () => {
    const a = await createCompany();
    const b = await createCompany();
    const emp = await insertEmployee(a.user.id);
    const doc = {
      employee_id: emp.id,
      category: "contrato",
      title: "Contrato",
      original_name: "contrato.pdf",
      mime_type: "application/pdf",
      size_bytes: 1000,
    };
    await as(a.user.id, (tx) =>
      tx`insert into public.employee_documents ${tx({ ...doc, storage_path: `${a.org}/${emp.id}/${randomUUID()}.pdf` })}`,
    );
    await expect(
      as(a.user.id, (tx) =>
        tx`insert into public.employee_documents ${tx({ ...doc, storage_path: `${b.org}/${emp.id}/${randomUUID()}.pdf` })}`,
      ),
    ).rejects.toMatchObject({ constraint_name: "employee_documents_path_check" });
  });

  it("no se puede adjuntar un documento a un empleado de otra empresa", async () => {
    const a = await createCompany();
    const b = await createCompany();
    const empB = await insertEmployee(b.user.id);
    await expect(
      as(a.user.id, (tx) =>
        tx`insert into public.employee_documents ${tx({
          employee_id: empB.id,
          category: "otro",
          title: "x",
          original_name: "x.pdf",
          mime_type: "application/pdf",
          size_bytes: 10,
          storage_path: `${a.org}/${empB.id}/${randomUUID()}.pdf`,
        })}`,
      ),
    ).rejects.toMatchObject({ constraint_name: "employee_documents_employee_fk" });
  });

  it("no se puede borrar un empleado que tiene documentos", async () => {
    const { user, org } = await createCompany();
    const emp = await insertEmployee(user.id);
    await as(user.id, (tx) =>
      tx`insert into public.employee_documents ${tx({
        employee_id: emp.id,
        category: "otro",
        title: "x",
        original_name: "x.pdf",
        mime_type: "application/pdf",
        size_bytes: 10,
        storage_path: `${org}/${emp.id}/${randomUUID()}.pdf`,
      })}`,
    );
    await expect(
      as(user.id, (tx) => tx`delete from public.employees where id = ${emp.id}`),
    ).rejects.toMatchObject({ constraint_name: "employee_documents_employee_fk" });
  });
});

describe("registro de actividad", () => {
  it("registra altas y cambios con autor real y solo nombres de campos", async () => {
    const { user } = await createCompany();
    const emp = await insertEmployee(user.id);
    await as(user.id, (tx) => tx`update public.employees set job_title = 'Soldador', phone = '600111222' where id = ${emp.id}`);
    const log = await as(user.id, (tx) =>
      tx`select actor_id, entity, action, changed_fields from public.audit_log
         where entity_id = ${emp.id} order by id`,
    );
    expect(log).toEqual([
      { actor_id: user.id, entity: "empleado", action: "crear", changed_fields: [] },
      { actor_id: user.id, entity: "empleado", action: "modificar", changed_fields: ["job_title", "phone"] },
    ]);
  });

  it("nadie puede escribir, cambiar ni borrar registros a mano (ni el propietario)", async () => {
    const { user, org } = await createCompany();
    await insertEmployee(user.id);
    await expect(
      as(user.id, (tx) =>
        tx`insert into public.audit_log (organization_id, entity, entity_id, action) values (${org}, 'empleado', ${randomUUID()}, 'crear')`,
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(as(user.id, (tx) => tx`delete from public.audit_log`)).rejects.toMatchObject({ code: "42501" });
    await owner`alter table public.audit_log no force row level security`;
    try {
      await expect(owner`update public.audit_log set action = 'eliminar'`).rejects.toMatchObject({
        message: "audit_log_is_immutable",
      });
      await expect(owner`delete from public.audit_log`).rejects.toMatchObject({ message: "audit_log_is_immutable" });
    } finally {
      await owner`alter table public.audit_log force row level security`;
    }
  });

  it("otra empresa no ve el registro de actividad ajeno", async () => {
    const a = await createCompany();
    const b = await createCompany();
    await insertEmployee(a.user.id);
    const rows = await as(b.user.id, (tx) => tx`select 1 from public.audit_log where organization_id = ${a.org}`);
    expect(rows).toHaveLength(0);
  });
});

describe("suspensiones", () => {
  it("empresa suspendida: sus usuarios pierden todo acceso", async () => {
    const { user, org } = await createCompany();
    await insertEmployee(user.id);
    const admin = await createAccount();
    await owner`select app.set_superadmin(${admin.email}, true)`;
    await as(admin.id, (tx) => tx`select app.admin_set_organization_status(${org}, 'suspended')`);
    const rows = await as(user.id, (tx) => tx`select 1 from public.employees`);
    expect(rows).toHaveLength(0);
    const [ctx] = await as(user.id, (tx) => tx`select app.current_org_id() as org`);
    expect(ctx.org).toBeNull();
    await expect(insertEmployee(user.id, { document_number: "87654321X" })).rejects.toBeTruthy();
  });

  it("cuenta suspendida: pierde el acceso a su empresa", async () => {
    const { user } = await createCompany();
    await insertEmployee(user.id);
    await owner`select app.set_account_status(${user.email}, 'suspended')`;
    const rows = await as(user.id, (tx) => tx`select 1 from public.employees`);
    expect(rows).toHaveLength(0);
  });
});

describe("panel de plataforma (superadmin)", () => {
  it("ve empresas y totales, pero nunca datos de personal", async () => {
    const { user, org } = await createCompany("Visible SL");
    await insertEmployee(user.id);
    const admin = await createAccount();
    await owner`select app.set_superadmin(${admin.email}, true)`;

    const list = await as(admin.id, (tx) =>
      tx<{ id: string; employee_count: number }[]>`select * from app.admin_list_organizations()`,
    );
    expect(list.find((o) => o.id === org)?.employee_count).toBe(1);

    const employees = await as(admin.id, (tx) => tx`select * from public.employees`);
    expect(employees).toHaveLength(0);
    const docs = await as(admin.id, (tx) => tx`select * from public.employee_documents`);
    expect(docs).toHaveLength(0);
  });

  it("un usuario normal no puede usar las funciones de plataforma", async () => {
    const { user, org } = await createCompany();
    await expect(as(user.id, (tx) => tx`select * from app.admin_list_organizations()`)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      as(user.id, (tx) => tx`select app.admin_set_organization_status(${org}, 'suspended')`),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
