-- =============================================================================
-- 0003 · Empresas y pertenencia
--
-- Un usuario pertenece (de momento) a UNA empresa, con rol `gerente`.
-- La empresa activa de cada petición SIEMPRE se deduce de la sesión con
-- app.current_org_id(); nunca llega desde un formulario.
-- Empresa suspendida, pertenencia suspendida o cuenta suspendida = sin acceso.
-- =============================================================================

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tax_id text,
  status text not null default 'active',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_name_check check (char_length(btrim(name)) between 2 and 120),
  constraint organizations_tax_id_check check (tax_id ~ '^[A-Z0-9]{9}$'),
  constraint organizations_status_check check (status in ('active', 'suspended'))
);
create unique index organizations_tax_id_key on public.organizations (tax_id) where tax_id is not null;

create trigger organizations_touch before update on public.organizations
  for each row execute function app.touch_updated_at();

create table public.memberships (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id),
  constraint memberships_one_org_per_user unique (user_id),
  constraint memberships_role_check check (role in ('gerente')),
  constraint memberships_status_check check (status in ('active', 'suspended'))
);

alter table public.organizations enable row level security;
alter table public.organizations force row level security;
alter table public.memberships enable row level security;
alter table public.memberships force row level security;

-- aw_definer: acceso completo, solo usado dentro de funciones que comprueban permisos.
grant select, insert, update on public.organizations to aw_definer;
grant select, insert, update on public.memberships to aw_definer;
create policy organizations_definer on public.organizations for all to aw_definer using (true) with check (true);
create policy memberships_definer on public.memberships for all to aw_definer using (true) with check (true);

-- -----------------------------------------------------------------------------
-- Contexto de empresa (SECURITY DEFINER para no depender de las propias políticas)
-- -----------------------------------------------------------------------------
create or replace function app.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.organization_id
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.profiles p on p.id = m.user_id
   where m.user_id = app.current_user_id()
     and m.status = 'active'
     and o.status = 'active'
     and p.status = 'active'
$$;

create or replace function app.current_org_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
    from public.memberships m
   where m.user_id = app.current_user_id()
     and m.organization_id = app.current_org_id()
$$;

create or replace function app.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.current_org_role() = 'gerente', false)
$$;

create or replace function app.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = app.current_user_id()
       and p.platform_role = 'superadmin'
       and p.status = 'active'
  )
$$;

alter function app.current_org_id() owner to aw_definer;
alter function app.current_org_role() owner to aw_definer;
alter function app.is_manager() owner to aw_definer;
alter function app.is_superadmin() owner to aw_definer;
revoke all on function app.current_org_id() from public;
revoke all on function app.current_org_role() from public;
revoke all on function app.is_manager() from public;
revoke all on function app.is_superadmin() from public;
grant execute on function app.current_org_id() to aw_authenticated;
grant execute on function app.current_org_role() to aw_authenticated;
grant execute on function app.is_manager() to aw_authenticated;
grant execute on function app.is_superadmin() to aw_authenticated;

-- -----------------------------------------------------------------------------
-- Políticas para usuarios
-- -----------------------------------------------------------------------------
grant select on public.organizations to aw_authenticated;
grant update (name, tax_id) on public.organizations to aw_authenticated;

create policy organizations_select_own on public.organizations
  for select to aw_authenticated
  using (id = app.current_org_id());

create policy organizations_update_manager on public.organizations
  for update to aw_authenticated
  using (id = app.current_org_id() and app.is_manager())
  with check (id = app.current_org_id() and app.is_manager());

grant select on public.memberships to aw_authenticated;

create policy memberships_select_same_org on public.memberships
  for select to aw_authenticated
  using (organization_id = app.current_org_id());

-- Compañeros de empresa pueden ver el nombre de los demás miembros.
create policy profiles_select_same_org on public.profiles
  for select to aw_authenticated
  using (id in (
    select m.user_id from public.memberships m
     where m.organization_id = app.current_org_id()
  ));

-- -----------------------------------------------------------------------------
-- Alta de empresa: la crea el propio usuario, que queda como gerente.
-- -----------------------------------------------------------------------------
create or replace function app.register_organization(p_name text, p_tax_id text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.current_user_id();
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if not exists (
    select 1 from auth."user" u
      join public.profiles p on p.id = u.id
     where u.id = v_uid and u."emailVerified" and p.status = 'active'
  ) then
    raise exception 'account_not_ready' using errcode = '42501';
  end if;

  if exists (select 1 from public.memberships m where m.user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.organizations (name, tax_id, created_by)
  values (btrim(p_name), nullif(upper(btrim(p_tax_id)), ''), v_uid)
  returning id into v_org;

  insert into public.memberships (organization_id, user_id, role)
  values (v_org, v_uid, 'gerente');

  return v_org;
end
$$;
alter function app.register_organization(text, text) owner to aw_definer;
revoke all on function app.register_organization(text, text) from public;
grant execute on function app.register_organization(text, text) to aw_authenticated;

-- -----------------------------------------------------------------------------
-- Estado de la pertenencia del usuario actual, para mostrar la pantalla
-- adecuada: 'none' (sin empresa), 'active', o 'suspended' (empresa o
-- pertenencia suspendida). No revela nada más.
-- -----------------------------------------------------------------------------
create or replace function app.my_membership_state()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.user_id is null then 'none'
    when m.status = 'active' and o.status = 'active' then 'active'
    else 'suspended'
  end
  from (select app.current_user_id() as uid) me
  left join public.memberships m on m.user_id = me.uid
  left join public.organizations o on o.id = m.organization_id
$$;
alter function app.my_membership_state() owner to aw_definer;
revoke all on function app.my_membership_state() from public;
grant execute on function app.my_membership_state() to aw_authenticated;
