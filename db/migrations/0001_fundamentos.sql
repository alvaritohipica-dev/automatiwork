-- =============================================================================
-- 0001 · Fundamentos de seguridad
--
-- Qué crea:
--   * Rol `aw_authenticated` (sin login): el ÚNICO rol con permisos sobre los
--     datos de negocio. La aplicación entra en él con `set local role` dentro de
--     cada transacción (ver src/server/db/user-context.ts).
--   * Esquema `app` con `app.current_user_id()`: devuelve el usuario de la
--     petición en curso (lo fija la app con `set_config(..., true)`, es decir,
--     solo para esa transacción).
--   * Endurecimiento del esquema `public`.
--
-- Qué NO crea: el usuario de conexión de la aplicación (tiene contraseña, así que
-- se crea una vez a mano; ver docs/BASE_DE_DATOS.md).
--
-- Regla para todas las migraciones futuras: toda tabla de negocio lleva
--   alter table ... enable row level security;
--   alter table ... force row level security;
-- Hay una prueba automática que falla si alguna tabla no lo cumple.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'aw_authenticated') then
    create role aw_authenticated nologin noinherit nobypassrls;
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- Esquema `public`: nadie crea objetos salvo el propietario de la base.
-- -----------------------------------------------------------------------------
revoke create on schema public from public;
revoke all on schema public from public;
grant usage on schema public to aw_authenticated;

-- -----------------------------------------------------------------------------
-- Esquema `app`: funciones de apoyo para las políticas RLS.
-- -----------------------------------------------------------------------------
create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to aw_authenticated;

-- Usuario de la petición en curso, o NULL si no hay.
-- `current_setting(..., true)` devuelve NULL/'' si no está fijado: sin contexto,
-- las políticas no casan con ninguna fila (falla cerrado).
create or replace function app.current_user_id()
returns uuid
language sql
stable
parallel safe
set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

revoke all on function app.current_user_id() from public;
grant execute on function app.current_user_id() to aw_authenticated;
