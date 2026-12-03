-- =============================================================================
-- 0002 · Autenticación (tablas de Better Auth) y perfiles
--
-- Roles nuevos:
--   * aw_auth_service: lo usa Better Auth. Solo toca el esquema `auth`.
--   * aw_definer: propietario de las funciones privilegiadas (SECURITY DEFINER).
--     No tiene login ni se salta RLS: solo puede lo que le conceden las
--     políticas `to aw_definer`. Cada función comprueba quién la llama.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'aw_definer') then
    create role aw_definer nologin noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'aw_auth_service') then
    create role aw_auth_service nologin noinherit nobypassrls;
  end if;
  -- El propietario necesita poder asignar funciones a aw_definer.
  if not pg_has_role(current_user, 'aw_definer', 'SET') then
    execute format('grant aw_definer to %I', current_user);
  end if;
end
$$;

grant usage, create on schema app to aw_definer;
grant usage on schema public to aw_definer;
grant execute on function app.current_user_id() to aw_definer;
grant usage on schema app to aw_auth_service;

-- -----------------------------------------------------------------------------
-- Utilidad: mantener updated_at
-- -----------------------------------------------------------------------------
create or replace function app.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;
revoke all on function app.touch_updated_at() from public;

-- -----------------------------------------------------------------------------
-- Esquema `auth`: tablas que gestiona Better Auth (generadas con su CLI y
-- revisadas a mano). Los nombres de columna en camelCase son los suyos.
-- -----------------------------------------------------------------------------
create schema if not exists auth;
revoke all on schema auth from public;
grant usage on schema auth to aw_auth_service;

create table auth."user" (
  "id" uuid default gen_random_uuid() not null primary key,
  "name" text not null,
  "email" text not null unique,
  "emailVerified" boolean not null,
  "image" text,
  "createdAt" timestamptz default current_timestamp not null,
  "updatedAt" timestamptz default current_timestamp not null
);

create table auth."session" (
  "id" uuid default gen_random_uuid() not null primary key,
  "expiresAt" timestamptz not null,
  "token" text not null unique,
  "createdAt" timestamptz default current_timestamp not null,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references auth."user" ("id") on delete cascade
);
create index "session_userId_idx" on auth."session" ("userId");

create table auth."account" (
  "id" uuid default gen_random_uuid() not null primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references auth."user" ("id") on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz default current_timestamp not null,
  "updatedAt" timestamptz not null
);
create index "account_userId_idx" on auth."account" ("userId");

create table auth."verification" (
  "id" uuid default gen_random_uuid() not null primary key,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz default current_timestamp not null,
  "updatedAt" timestamptz default current_timestamp not null
);
create index "verification_identifier_idx" on auth."verification" ("identifier");

create table auth."rateLimit" (
  "id" uuid default gen_random_uuid() not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);

grant select, insert, update, delete on all tables in schema auth to aw_auth_service;

-- aw_definer solo puede leer lo imprescindible de las cuentas.
grant usage on schema auth to aw_definer;
grant select ("id", "email", "emailVerified", "name") on auth."user" to aw_definer;
grant select, delete on auth."session" to aw_definer;

-- -----------------------------------------------------------------------------
-- Perfiles: uno por cuenta, con el MISMO id (es el que usa RLS).
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth."user" (id) on delete cascade,
  full_name text not null,
  platform_role text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_check check (char_length(btrim(full_name)) between 1 and 120),
  constraint profiles_platform_role_check check (platform_role in ('superadmin')),
  constraint profiles_status_check check (status in ('active', 'suspended'))
);

create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

grant select on public.profiles to aw_authenticated;
grant update (full_name) on public.profiles to aw_authenticated;

create policy profiles_select_own on public.profiles
  for select to aw_authenticated
  using (id = app.current_user_id());

create policy profiles_update_own on public.profiles
  for update to aw_authenticated
  using (id = app.current_user_id())
  with check (id = app.current_user_id());

grant select, insert, update on public.profiles to aw_definer;
create policy profiles_definer on public.profiles
  for all to aw_definer
  using (true) with check (true);

-- Al crearse una cuenta se crea su perfil (en la misma transacción).
create or replace function app.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(coalesce(nullif(btrim(new.name), ''), split_part(new.email, '@', 1)), 120)
  );
  return new;
end
$$;
alter function app.handle_new_user() owner to aw_definer;
revoke all on function app.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth."user"
  for each row execute function app.handle_new_user();

-- Better Auth la consulta antes de crear una sesión.
create or replace function app.account_is_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.status = 'active' from public.profiles p where p.id = p_user), false)
$$;
alter function app.account_is_active(uuid) owner to aw_definer;
revoke all on function app.account_is_active(uuid) from public;
grant execute on function app.account_is_active(uuid) to aw_auth_service;

-- Superadmin de la plataforma. ¿Quién lo es? Solo lo decide el propietario de
-- la base (npm run admin:superadmin). No se concede a ningún rol de la app.
create or replace function app.set_superadmin(p_email text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
     set platform_role = case when p_enabled then 'superadmin' end
    from auth."user" u
   where u.id = p.id and lower(u.email) = lower(btrim(p_email));
  if not found then
    raise exception 'No existe ninguna cuenta con ese correo.';
  end if;
end
$$;
alter function app.set_superadmin(text, boolean) owner to aw_definer;
revoke all on function app.set_superadmin(text, boolean) from public;

-- Suspender / reactivar una cuenta (también solo el propietario de la base).
create or replace function app.set_account_status(p_email text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.profiles p
     set status = p_status
    from auth."user" u
   where u.id = p.id and lower(u.email) = lower(btrim(p_email))
  returning p.id into v_id;
  if v_id is null then
    raise exception 'No existe ninguna cuenta con ese correo.';
  end if;
  if p_status = 'suspended' then
    delete from auth."session" where "userId" = v_id;
  end if;
end
$$;
alter function app.set_account_status(text, text) owner to aw_definer;
revoke all on function app.set_account_status(text, text) from public;
