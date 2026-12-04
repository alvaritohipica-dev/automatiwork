# Arquitectura

## Piezas

| Pieza | Tecnología | Dónde vive el código |
|---|---|---|
| Web y servidor | Next.js 16 (App Router, Server Actions, `src/proxy.ts`) | `src/app`, `src/components` |
| Base de datos | PostgreSQL 16–18 (Railway o Neon, región UE) | `db/migrations`, `src/server/db` |
| Inicio de sesión | Better Auth 1.7 (tablas en el esquema `auth`) | `src/server/auth` |
| Archivos | S3 compatible: Railway Buckets o Cloudflare R2 (producción), moto (pruebas) | `src/server/storage` |
| Correo | Resend (producción); carpeta/consola en desarrollo | `src/server/email` |
| Validación | Zod 4, compartida entre formulario y servidor | `src/lib` |

`src/server/**` solo se ejecuta en el servidor (`server-only`). `src/lib/**` es
código puro y probado con pruebas unitarias.

## Publicación en Railway

Railway da **una sola** cuenta de base de datos, con todos los poderes. Por eso,
al arrancar (`npm start` → `scripts/arrancar.ts` → `db/railway.ts`):

1. Con esa cuenta se aplican las migraciones.
2. La primera vez se generan las contraseñas de `automatiwork_app` y
   `automatiwork_auth` y el secreto de sesiones, y se guardan en
   `app_meta.railway_secrets`, que ni la app ni el inicio de sesión pueden leer
   (comprobado en `tests/db/railway.test.ts`).
3. Se crean o actualizan esos dos usuarios y se comprueba que son seguros.
4. Se arranca Next.js con un entorno **sin** la cuenta con todos los poderes: solo
   los usuarios sin privilegios. Las variables del almacén de Railway
   (`ENDPOINT`, `BUCKET`…) se pasan a `S3_*`.
5. Si hay `ADMIN_EMAIL`, en cuanto esa cuenta existe y está confirmada se la
   nombra administradora de la plataforma (se comprueba durante 2 horas tras cada arranque).

Límite honesto: el proceso que arranca la app (no la app) sí conoce la cuenta con
todos los poderes, porque Railway la pone en el contenedor. La app nunca la recibe,
y el aislamiento entre empresas lo sigue imponiendo la base de datos (RLS).
Con Neon (ver `PUBLICAR.md`) esa cuenta ni siquiera llega al servidor.

## Quién puede crear cuenta

- `REGISTRATION_OPEN=true`: cualquiera.
- Si no, solo `ADMIN_EMAIL` (para que el dueño cree la suya). A cualquier otro correo
  se le responde igual que si se hubiera registrado, sin crear nada ni enviar correo:
  no se revela quién es el administrador. Lo impone también un hook de Better Auth.

## Pantallas

- Público: `/`, `/entrar`, `/registro`, `/recuperar-contrasena`, `/restablecer-contrasena`, `/confirmar-correo`, `/legal/*`.
- Sin empresa todavía: `/crear-empresa`. Empresa suspendida: `/empresa-suspendida`.
- Gerente: `/app` (resumen), `/app/empleados` (lista, alta, ficha, edición, documentos, foto), `/app/empresa`, `/app/cuenta`.
- Plataforma: `/admin` (empresas, suspender/reactivar), `/admin/cuenta`.

## Identidades en la base de datos

| Usuario | Puede | Se usa en |
|---|---|---|
| Propietario (`neondb_owner`) | Todo; crea tablas | Solo `npm run db:migrate` y `npm run admin:superadmin`, desde tu ordenador |
| `automatiwork_app` (NOINHERIT) | Nada por sí mismo; entra en `aw_authenticated` dentro de cada transacción | `DATABASE_URL` |
| `automatiwork_auth` (miembro de `aw_auth_service`) | Solo el esquema `auth` | `AUTH_DATABASE_URL` |
| `aw_definer` | Dueño de las funciones `SECURITY DEFINER`, con políticas propias | Interno |

Al arrancar, la aplicación comprueba los dos usuarios de conexión (no
superusuario, no salta RLS, no es dueño de nada, no tiene más rol del debido) y
**se niega a funcionar** si algo falla. `DATABASE_URL` y `AUTH_DATABASE_URL`
deben ser distintas.

## Cómo llega una petición a los datos

1. `src/proxy.ts` redirige a `/entrar` si no hay cookie de sesión (solo es un atajo; no es la seguridad).
2. La página o acción llama a `requireOrgSession()` / `requirePermission()` / `requireSuperadmin()` (`src/server/auth/session.ts`), que valida la sesión con Better Auth y lee perfil, empresa, rol y estado.
3. Las consultas pasan por `withUserContext(userId, fn)`: abre una transacción, hace `set local role aw_authenticated` y `set_config('app.user_id', …, true)`. Al terminar se deshace todo (compatible con el pooler de Neon).
4. Las políticas RLS (forzadas en todas las tablas) solo devuelven filas de la empresa de ese usuario. `organization_id` lo pone la base (`app.current_org_id()`), nunca el formulario.

## Reglas de seguridad que cumple (y dónde)

- **Sin acceso entre empresas**: comprobado en el servidor y en la base (RLS forzada). La migración falla si una tabla no tiene RLS forzada. Pruebas: `tests/db/aislamiento.test.ts` y la prueba E2E "AISLAMIENTO".
- **Cuenta o empresa suspendida = sin permisos**: la sesión no se crea para cuentas suspendidas (hook de Better Auth + `app.account_is_active`), suspender borra sus sesiones, y las funciones de la base devuelven sin permisos.
- **El superadmin nunca ve datos del personal**: solo usa `app.admin_list_organizations()` (nombre, estado, número de empleados).
- **Autoría no falsificable**: `created_by`, `updated_by`, `uploaded_by` los fija un trigger de la base.
- **Registro de actividad inmutable**: `audit_log` no admite cambios ni borrados; guarda qué campos cambiaron, no sus valores.
- **Archivos privados**: ruta `{empresa}/{empleado}/{uuid}.{ext}`, comprobación de extensión **y** firma real del archivo, documentos ≤ 4 MB, fotos ≤ 2 MB, enlaces firmados de 60 s, `Cache-Control: no-store`.
- **Errores de base traducidos** por nombre de restricción (`src/lib/db-errors.ts`): nunca se muestra el error técnico.
- **Mensajes de acceso neutros**: no revelan si un correo existe. Los enlaces de correo se canjean con un botón (POST), no al abrirlos. Contraseña de 10 a 72 bytes. Límite de intentos propio, sin guardar IP ni correo en claro (HMAC).
- **Registro cerrado por defecto** (`REGISTRATION_OPEN=false`).
- **Cabeceras**: CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, HSTS en producción; páginas privadas con `no-store`.
- **Secretos**: solo en `.env.local` (ignorado por Git), en los *Secrets* de GitHub (para los botones de instalación; GitHub los oculta en los registros) y en Vercel como "Sensitive". La clave del propietario nunca va a Vercel. La validación de `src/server/env.ts` exige https, Resend y R2 en producción.

## Límites conocidos (decisiones, no errores)

- Una persona pertenece a una sola empresa y el único rol es **gerente**. No hay invitaciones.
- El número de la Seguridad Social se valida como 12 dígitos, sin dígito de control.
- Las subidas pasan por el servidor (máx. 4 MB por el límite de Vercel). Para archivos mayores habría que subir directo a R2.
- Los textos legales son borradores.
