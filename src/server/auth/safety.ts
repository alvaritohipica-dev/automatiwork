/**
 * El usuario de base de Better Auth solo debe poder tocar el esquema `auth`.
 * Si tiene más poder del debido, la aplicación no arranca.
 */
import type { Pool } from "pg";

export class UnsafeAuthConnectionError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Conexión de autenticación insegura: ${problems.join("; ")}`);
    this.problems = problems;
    this.name = "UnsafeAuthConnectionError";
  }
}

export async function assertSafeAuthConnection(pool: Pool): Promise<void> {
  const { rows } = await pool.query<{
    is_super: boolean;
    bypass_rls: boolean;
    owns_objects: boolean;
    business_role: boolean;
    auth_service: boolean;
    search_path_ok: boolean;
  }>(`
    select
      r.rolsuper as is_super,
      r.rolbypassrls as bypass_rls,
      exists (
        select 1 from pg_namespace n
         where pg_has_role(current_user, n.nspowner, 'USAGE')
           and n.nspname in ('public', 'app', 'app_meta', 'auth')
      ) as owns_objects,
      pg_has_role(current_user, 'aw_authenticated', 'MEMBER')
        or pg_has_role(current_user, 'aw_definer', 'MEMBER') as business_role,
      pg_has_role(current_user, 'aw_auth_service', 'USAGE') as auth_service,
      coalesce((
        select n.nspname = 'auth' from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where c.oid = to_regclass('"user"')
      ), false) as search_path_ok
    from pg_roles r where r.rolname = current_user`);
  const row = rows[0];
  const problems: string[] = [];
  if (!row) problems.push("no se pudo leer el rol de conexión");
  else {
    if (row.is_super) problems.push("es superusuario");
    if (row.bypass_rls) problems.push("puede saltarse RLS");
    if (row.owns_objects) problems.push("es propietario de esquemas de la base");
    if (row.business_role) problems.push("tiene acceso a datos de negocio");
    if (!row.auth_service) problems.push("no tiene el rol aw_auth_service");
    if (!row.search_path_ok) problems.push("su search_path no apunta al esquema auth");
  }
  if (problems.length > 0) throw new UnsafeAuthConnectionError(problems);
}
