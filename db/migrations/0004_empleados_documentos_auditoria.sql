-- =============================================================================
-- 0004 · Empleados, documentos, auditoría y panel de plataforma
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Extensiones para la búsqueda (sin tildes y por trozos de palabra)
-- -----------------------------------------------------------------------------
create schema if not exists extensions;
revoke all on schema extensions from public;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
grant usage on schema extensions to aw_authenticated, aw_definer;

create or replace function app.normalize_search(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')))
$$;
revoke all on function app.normalize_search(text) from public;
grant execute on function app.normalize_search(text) to aw_authenticated, aw_definer;

-- -----------------------------------------------------------------------------
-- Validación de DNI / NIE (letra de control)
-- -----------------------------------------------------------------------------
create or replace function app.is_valid_spanish_id(p_type text, p_number text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  letters constant text := 'TRWAGMYFPDXBNJZSQVHLCKE';
  digits text;
begin
  if p_number is null then
    return false;
  end if;
  if p_type = 'dni' then
    if p_number !~ '^[0-9]{8}[A-Z]$' then return false; end if;
    digits := left(p_number, 8);
  elsif p_type = 'nie' then
    if p_number !~ '^[XYZ][0-9]{7}[A-Z]$' then return false; end if;
    digits := translate(left(p_number, 1), 'XYZ', '012') || substr(p_number, 2, 7);
  elsif p_type = 'pasaporte' then
    return p_number ~ '^[A-Z0-9]{5,20}$';
  else
    return false;
  end if;
  return substr(letters, (digits::bigint % 23)::int + 1, 1) = right(p_number, 1);
end
$$;
revoke all on function app.is_valid_spanish_id(text, text) from public;
grant execute on function app.is_valid_spanish_id(text, text) to aw_authenticated, aw_definer;

-- -----------------------------------------------------------------------------
-- Campos de autoría que nadie puede falsificar
-- -----------------------------------------------------------------------------
create or replace function app.stamp_authorship()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := app.current_user_id();
    new.created_at := now();
    new.updated_by := new.created_by;
    new.updated_at := new.created_at;
  else
    if new.organization_id is distinct from old.organization_id or new.id is distinct from old.id then
      raise exception 'immutable_identity' using errcode = '42501';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := app.current_user_id();
    new.updated_at := now();
  end if;
  return new;
end
$$;
revoke all on function app.stamp_authorship() from public;

-- -----------------------------------------------------------------------------
-- Empleados
-- -----------------------------------------------------------------------------
create table public.employees (
  organization_id uuid not null default app.current_org_id()
    references public.organizations (id) on delete cascade,
  id uuid not null default gen_random_uuid() primary key,
  first_name text not null,
  last_name text not null,
  document_type text not null,
  document_number text not null,
  social_security_number text,
  email text,
  phone text,
  birth_date date,
  job_title text,
  department text,
  contract_type text not null,
  workday text not null default 'completa',
  hire_date date not null,
  end_date date,
  status text not null default 'activo',
  notes text,
  photo_path text,
  search_text text generated always as (
    app.normalize_search(
      first_name || ' ' || last_name || ' ' || document_number || ' ' ||
      coalesce(email, '') || ' ' || coalesce(job_title, '') || ' ' || coalesce(department, '')
    )
  ) stored,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint employees_org_id_key unique (organization_id, id),
  constraint employees_document_unique unique (organization_id, document_number),
  constraint employees_first_name_check check (char_length(btrim(first_name)) between 1 and 80),
  constraint employees_last_name_check check (char_length(btrim(last_name)) between 1 and 120),
  constraint employees_document_type_check check (document_type in ('dni', 'nie', 'pasaporte')),
  constraint employees_document_number_check check (app.is_valid_spanish_id(document_type, document_number)),
  constraint employees_ssn_check check (social_security_number ~ '^[0-9]{12}$'),
  constraint employees_email_check check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint employees_phone_check check (phone ~ '^\+?[0-9]{9,15}$'),
  constraint employees_job_title_check check (char_length(job_title) <= 120),
  constraint employees_department_check check (char_length(department) <= 120),
  constraint employees_contract_type_check check (contract_type in
    ('indefinido', 'temporal', 'fijo_discontinuo', 'practicas', 'formacion', 'otro')),
  constraint employees_workday_check check (workday in ('completa', 'parcial')),
  constraint employees_status_check check (status in ('activo', 'baja', 'finalizado')),
  constraint employees_dates_check check (end_date is null or end_date >= hire_date),
  constraint employees_birth_date_check check (birth_date between date '1900-01-01' and hire_date),
  constraint employees_notes_check check (char_length(notes) <= 2000),
  constraint employees_photo_path_check check (
    photo_path ~ ('^' || organization_id::text || '/' || id::text || '/foto-[0-9a-f-]{36}\.(jpg|png|webp)$'))
);

create index employees_org_name_idx on public.employees (organization_id, last_name, first_name);
create index employees_org_status_idx on public.employees (organization_id, status);
create index employees_search_trgm_idx on public.employees
  using gin (search_text extensions.gin_trgm_ops);

create trigger employees_authorship before insert or update on public.employees
  for each row execute function app.stamp_authorship();

alter table public.employees enable row level security;
alter table public.employees force row level security;

grant select, insert, delete on public.employees to aw_authenticated;
grant update (
  first_name, last_name, document_type, document_number, social_security_number, email, phone,
  birth_date, job_title, department, contract_type, workday, hire_date, end_date, status, notes, photo_path
) on public.employees to aw_authenticated;

create policy employees_select on public.employees
  for select to aw_authenticated
  using (organization_id = app.current_org_id());

create policy employees_insert on public.employees
  for insert to aw_authenticated
  with check (organization_id = app.current_org_id() and app.is_manager());

create policy employees_update on public.employees
  for update to aw_authenticated
  using (organization_id = app.current_org_id() and app.is_manager())
  with check (organization_id = app.current_org_id() and app.is_manager());

create policy employees_delete on public.employees
  for delete to aw_authenticated
  using (organization_id = app.current_org_id() and app.is_manager());

-- -----------------------------------------------------------------------------
-- Documentos de empleados (el archivo vive en el almacén privado; aquí, su ficha)
-- Ciclo: se crea 'pendiente' -> se sube el archivo -> 'disponible'.
-- Las fichas 'pendiente' antiguas se limpian (con su archivo, si llegó a subirse).
-- -----------------------------------------------------------------------------
create table public.employee_documents (
  organization_id uuid not null default app.current_org_id(),
  employee_id uuid not null,
  id uuid not null default gen_random_uuid() primary key,
  category text not null,
  title text not null,
  original_name text not null,
  mime_type text not null,
  size_bytes integer not null,
  storage_path text not null,
  status text not null default 'pendiente',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint employee_documents_employee_fk foreign key (organization_id, employee_id)
    references public.employees (organization_id, id) on delete restrict,
  constraint employee_documents_storage_path_key unique (storage_path),
  constraint employee_documents_category_check check (category in
    ('contrato', 'nomina', 'identificacion', 'formacion', 'medico', 'otro')),
  constraint employee_documents_title_check check (char_length(btrim(title)) between 1 and 150),
  constraint employee_documents_original_name_check check (char_length(original_name) between 1 and 255),
  constraint employee_documents_mime_check check (mime_type in
    ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint employee_documents_size_check check (size_bytes between 1 and 4194304),
  constraint employee_documents_status_check check (status in ('pendiente', 'disponible')),
  constraint employee_documents_path_check check (
    storage_path ~ ('^' || organization_id::text || '/' || employee_id::text || '/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'))
);

create index employee_documents_employee_idx on public.employee_documents (organization_id, employee_id, created_at desc);
create index employee_documents_pending_idx on public.employee_documents (organization_id, created_at) where status = 'pendiente';

create trigger employee_documents_authorship before insert or update on public.employee_documents
  for each row execute function app.stamp_authorship();

alter table public.employee_documents enable row level security;
alter table public.employee_documents force row level security;

grant select, insert, delete on public.employee_documents to aw_authenticated;
grant update (status, title, category) on public.employee_documents to aw_authenticated;

create policy employee_documents_select on public.employee_documents
  for select to aw_authenticated
  using (organization_id = app.current_org_id());

create policy employee_documents_insert on public.employee_documents
  for insert to aw_authenticated
  with check (organization_id = app.current_org_id() and app.is_manager());

create policy employee_documents_update on public.employee_documents
  for update to aw_authenticated
  using (organization_id = app.current_org_id() and app.is_manager())
  with check (organization_id = app.current_org_id() and app.is_manager());

create policy employee_documents_delete on public.employee_documents
  for delete to aw_authenticated
  using (organization_id = app.current_org_id() and app.is_manager());

-- -----------------------------------------------------------------------------
-- Registro de actividad: inmutable, lo escriben solo los disparadores.
-- Guarda QUÉ campos cambiaron, no sus valores (no duplica datos personales).
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id),
  actor_id uuid,
  entity text not null,
  entity_id uuid not null,
  action text not null,
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint audit_log_entity_check check (entity in ('empleado', 'documento', 'empresa')),
  constraint audit_log_action_check check (action in ('crear', 'modificar', 'eliminar'))
);
create index audit_log_org_idx on public.audit_log (organization_id, created_at desc);

alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;

grant select on public.audit_log to aw_authenticated;
create policy audit_log_select_manager on public.audit_log
  for select to aw_authenticated
  using (organization_id = app.current_org_id() and app.is_manager());

grant insert on public.audit_log to aw_definer;
create policy audit_log_insert_definer on public.audit_log
  for insert to aw_definer
  with check (true);

create or replace function app.forbid_audit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log_is_immutable' using errcode = '42501';
end
$$;
revoke all on function app.forbid_audit_change() from public;

create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function app.forbid_audit_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function app.forbid_audit_change();

create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := tg_argv[0];
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_fields text[] := '{}';
  v_ignore text[] := array['updated_at', 'updated_by', 'search_text'];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}')
      into v_fields
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value
       and not (n.key = any (v_ignore));
    if cardinality(v_fields) = 0 then
      return new;
    end if;
  end if;

  insert into public.audit_log (organization_id, actor_id, entity, entity_id, action, changed_fields)
  values (
    (case when v_entity = 'empresa' then v_row ->> 'id' else v_row ->> 'organization_id' end)::uuid,
    app.current_user_id(),
    v_entity,
    (v_row ->> 'id')::uuid,
    case tg_op when 'INSERT' then 'crear' when 'UPDATE' then 'modificar' else 'eliminar' end,
    v_fields
  );
  return coalesce(new, old);
end
$$;
alter function app.audit_row() owner to aw_definer;
revoke all on function app.audit_row() from public;

create trigger employees_audit after insert or update or delete on public.employees
  for each row execute function app.audit_row('empleado');
create trigger employee_documents_audit after insert or delete on public.employee_documents
  for each row execute function app.audit_row('documento');
create trigger organizations_audit after update on public.organizations
  for each row execute function app.audit_row('empresa');

-- -----------------------------------------------------------------------------
-- Panel de plataforma (superadmin): ve empresas y totales, NUNCA datos de personal.
-- -----------------------------------------------------------------------------
grant select (organization_id) on public.employees to aw_definer;
create policy employees_definer_count on public.employees for select to aw_definer using (true);

create or replace function app.admin_list_organizations()
returns table (
  id uuid,
  name text,
  tax_id text,
  status text,
  created_at timestamptz,
  member_count integer,
  employee_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_superadmin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select o.id, o.name, o.tax_id, o.status, o.created_at,
           (select count(*)::int from public.memberships m where m.organization_id = o.id),
           (select count(*)::int from public.employees e where e.organization_id = o.id)
      from public.organizations o
     order by o.created_at desc;
end
$$;
alter function app.admin_list_organizations() owner to aw_definer;
revoke all on function app.admin_list_organizations() from public;
grant execute on function app.admin_list_organizations() to aw_authenticated;

create or replace function app.admin_set_organization_status(p_org uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not app.is_superadmin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.organizations set status = p_status where id = p_org;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end
$$;
alter function app.admin_set_organization_status(uuid, text) owner to aw_definer;
revoke all on function app.admin_set_organization_status(uuid, text) from public;
grant execute on function app.admin_set_organization_status(uuid, text) to aw_authenticated;
