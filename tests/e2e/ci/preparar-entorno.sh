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

# Los usuarios de la aplicación se crean con el mismo script que en producción.
APP_DB_PASSWORD=e2e-app-clave-solo-pruebas \
AUTH_DB_PASSWORD=e2e-auth-clave-solo-pruebas \
  npm run db:usuarios

npm run s3:crear-bucket
