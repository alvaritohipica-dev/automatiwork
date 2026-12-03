#!/usr/bin/env bash
# Prepara una base de datos y un almacén S3 de PRUEBAS para las pruebas de
# extremo a extremo (GitHub Actions o un equipo de desarrollo con Linux).
# NUNCA apuntes estas variables a servicios con datos reales.
set -euo pipefail

ADMIN_URL="${TEST_DATABASE_ADMIN_URL:?Falta TEST_DATABASE_ADMIN_URL}"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
create role e2e_owner login password 'e2e_owner_pw' createrole;
create role aw_authenticated nologin noinherit;
create role aw_definer nologin noinherit;
create role aw_auth_service nologin noinherit;
grant aw_authenticated, aw_definer, aw_auth_service to e2e_owner with admin option;
SQL
psql "$ADMIN_URL" -q -c "create database e2e owner e2e_owner"

export DATABASE_URL_MIGRATIONS="postgresql://e2e_owner:e2e_owner_pw@localhost:5432/e2e"
npm run db:migrate

psql "${ADMIN_URL%/*}/e2e" -v ON_ERROR_STOP=1 -q <<'SQL'
create role e2e_app login password 'e2e_app_pw' noinherit;
grant aw_authenticated to e2e_app;
create role e2e_auth login password 'e2e_auth_pw' inherit;
grant aw_auth_service to e2e_auth;
alter role e2e_auth in database e2e set search_path = auth;
SQL

node scripts/crear-bucket.ts
