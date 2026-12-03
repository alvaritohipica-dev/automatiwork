# Base de datos: cómo está protegida y cómo se instala

## La idea en una frase

La aplicación se conecta con un usuario **sin permisos propios**. En cada petición
entra, solo durante esa petición, en el rol `aw_authenticated` y le dice a la base
**quién** está pidiendo los datos. Las reglas de la base (RLS) solo devuelven las
filas de la empresa de esa persona. Al acabar la petición, todo se deshace.

## Las identidades

| Usuario de base | Para qué | Dónde se usa |
|---|---|---|
| **Propietario** (en Neon, `neondb_owner`) | Crear y cambiar tablas (migraciones), nombrar superadmin | Solo `npm run db:migrate` y `npm run admin:superadmin`, variable `DATABASE_URL_MIGRATIONS`. **Nunca** en Vercel. |
| **`automatiwork_app`** (NOINHERIT) | Conexión de la aplicación | Variable `DATABASE_URL`. |
| **`automatiwork_auth`** (miembro de `aw_auth_service`) | Conexión de Better Auth, solo esquema `auth` | Variable `AUTH_DATABASE_URL`. |
| `aw_authenticated` | Rol sin login con los permisos de negocio | La app entra en él dentro de cada transacción. |
| `aw_definer` | Dueño de las funciones `SECURITY DEFINER` | Interno; nadie se conecta con él. |
| `aw_auth_service` | Permisos sobre el esquema `auth` | Lo hereda `automatiwork_auth`. |

Todas las tablas de `public` y `app` tienen RLS **forzada** (`force row level security`):
ni el propietario de la tabla se la salta. Si una migración crea una tabla sin RLS
forzada, `npm run db:migrate` falla.

Al arrancar, la aplicación comprueba sus dos usuarios de conexión (no superusuario,
no propietario de nada, no salta RLS, sin roles de más, `search_path` correcto en el
de autenticación). Si algo falla, **se niega a funcionar**.

## Tablas

- `auth.*`: cuentas, sesiones y tokens de Better Auth (contraseñas cifradas).
- `profiles`: nombre, rol de plataforma (`superadmin`) y estado de cada cuenta.
- `organizations`, `memberships`: empresas y su gerente (una empresa por persona).
- `employees`, `employee_documents`: personal y sus documentos (los archivos viven en R2).
- `audit_log`: registro de actividad inmutable.
- `app_meta.schema_migrations`: migraciones aplicadas, con su huella (sha256).

## Instalación en Neon

Ver [`PUBLICAR.md`](PUBLICAR.md), paso 2.

## Cómo escribir consultas en la aplicación

```ts
import { withUserContext } from "@/server/db";

const filas = await withUserContext(session.userId, (tx) =>
  tx`select id, nombre from employees order by nombre`,
);
```

- `session.userId` sale **siempre** de la sesión verificada, nunca de un formulario.
- No hay otra forma de consultar datos de negocio: el pool no se exporta.

## Pruebas

```powershell
npm run db:test
```

Crea una base temporal, aplica las migraciones, prueba el aislamiento y la borra.
Necesita un PostgreSQL de pruebas (`TEST_DATABASE_ADMIN_URL`). En tu Windows no
hace falta: **GitHub las ejecuta solo** en cada cambio (ver `.github/workflows/ci.yml`).
**Nunca** apuntes `TEST_DATABASE_ADMIN_URL` a una base con datos reales.

Qué demuestran (60 pruebas; detalle en [`PRUEBAS.md`](PRUEBAS.md)), entre otras cosas:

- Cada usuario ve solo los datos de su empresa; uno sin empresa no ve nada.
- No se puede insertar, modificar, borrar ni mover datos hacia otra empresa.
- Sin contexto, la aplicación no ve nada (falla cerrado).
- La identidad no se queda pegada a una conexión reutilizada, ni tras un error.
- 200 peticiones simultáneas de dos empresas no se mezclan nunca.
- Ni el propietario de las tablas se salta las reglas.
- La app rechaza arrancar con un usuario de conexión inseguro.
