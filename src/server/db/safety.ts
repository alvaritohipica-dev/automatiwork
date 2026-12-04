/**
 * Comprueba que el usuario de conexión de la aplicación es seguro:
 *   - no es superusuario ni puede saltarse RLS,
 *   - no es propietario de ninguna tabla/función de la aplicación,
 *   - no hereda permisos de `aw_authenticated` (sin `set local role` no ve nada),
 *   - pero SÍ puede entrar en `aw_authenticated`.
 *
 * Si algo falla, la aplicación se niega a arrancar: mejor caída que expuesta.
 */
import type postgres from "postgres";
import { APP_ROLE } from "./user-context.ts";

export class UnsafeConnectionError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Conexión de base de datos insegura: ${problems.join("; ")}`);
    this.problems = problems;
    this.name = "UnsafeConnectionError";
  }
}

type RoleCheck = {
  is_super: boolean;
  bypass_rls: boolean;
  owns_objects: boolean;
  inherits_app_role: boolean;
  can_set_app_role: boolean;
};

export async function assertSafeConnection(sql: postgres.Sql): Promise<void> {
  const [row] = await sql<RoleCheck[]>`
    select
      r.rolsuper as is_super,
      r.rolbypassrls as bypass_rls,
      exists (
        select 1 from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where pg_has_role(current_user, c.relowner, 'USAGE')
          and n.nspname in ('public', 'app', 'app_meta')
      ) or exists (
        select 1 from pg_namespace n
        where pg_has_role(current_user, n.nspowner, 'USAGE')
          and n.nspname in ('public', 'app', 'app_meta')
      ) as owns_objects,
      pg_has_role(current_user, ${APP_ROLE}, 'USAGE') as inherits_app_role,
      pg_has_role(current_user, ${APP_ROLE}, 'SET') as can_set_app_role
    from pg_roles r
    where r.rolname = current_user`;

  const problems: string[] = [];
  if (!row) problems.push("no se pudo leer el rol de conexión");
  else {
    if (row.is_super) problems.push("el usuario de conexión es superusuario");
    if (row.bypass_rls) problems.push("el usuario de conexión puede saltarse RLS");
    if (row.owns_objects) problems.push("el usuario de conexión es propietario de objetos de la base");
    if (row.inherits_app_role) problems.push(`el usuario de conexión hereda los permisos de ${APP_ROLE} (debe ser NOINHERIT)`);
    if (!row.can_set_app_role) problems.push(`el usuario de conexión no puede entrar en ${APP_ROLE}`);
  }
  if (problems.length > 0) throw new UnsafeConnectionError(problems);
}
