# Publicar AUTOMATIWORK paso a paso

Guía para hacerlo sin saber programar, desde **Windows PowerShell**.
Tiempo aproximado: 1–2 horas la primera vez.

> **Reglas de oro**
> - Las claves y contraseñas solo se pegan en **`.env.local`** (en tu ordenador) y en **Vercel** (marcadas como "Sensitive"). **Nunca** en un chat, un correo ni GitHub.
> - Si un paso no da el resultado esperado, para y haz una captura de pantalla del error.
> - Varios servicios tienen planes de pago. Revisa el precio antes de aceptar nada.

## 0. Lo que necesitas

- Node.js 22 o superior (<https://nodejs.org>, versión "LTS"). Compruébalo con:
  ```powershell
  node --version
  ```
  Resultado esperado: `v22.x.x` o mayor.
- Un dominio propio (por ejemplo `tuempresa.es`) para enviar correos.
- Cuentas en: **Neon**, **Cloudflare**, **Resend**, **Vercel** (las cuatro tienen plan gratuito para empezar).

## 1. Descargar el proyecto

```powershell
cd $HOME\Documents
git clone https://github.com/alvaritohipica-dev/automatiwork.git
cd automatiwork
git checkout reconstruccion-sin-supabase
npm install
Copy-Item .env.example .env.local
notepad .env.local
```

Resultado esperado: se abre el Bloc de notas con `.env.local`. Lo irás
rellenando en los pasos siguientes. **Guarda** (Ctrl+G) cada vez.

## 2. Base de datos (Neon)

1. En <https://console.neon.tech> crea un proyecto. **Región: Europe (Frankfurt)** u otra de la UE. Versión de Postgres: 16 o superior.
2. En **Connect**, desactiva "Connection pooling" y copia la cadena (usuario `neondb_owner`). Pégala en `.env.local` como `DATABASE_URL_MIGRATIONS=`.
3. Instala las tablas:
   ```powershell
   npm run db:migrate
   ```
   Resultado esperado: `Listo. Aplicadas: 4. Ya estaban: 0.`
4. Inventa **dos contraseñas largas distintas** (ver el paso 5 para generarlas). En Neon, abre **SQL Editor** y ejecuta (cambiando `CLAVE_APP` y `CLAVE_AUTH` por esas contraseñas):
   ```sql
   create role automatiwork_app login password 'CLAVE_APP' noinherit;
   grant aw_authenticated to automatiwork_app;

   create role automatiwork_auth login password 'CLAVE_AUTH' inherit;
   grant aw_auth_service to automatiwork_auth;
   alter role automatiwork_auth in database neondb set search_path = auth;
   ```
   Resultado esperado: `CREATE ROLE`, `GRANT`… sin errores.
5. Para generar una contraseña aleatoria en PowerShell:
   ```powershell
   -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})
   ```
6. En **Connect**, **activa** "Connection pooling" (el host lleva `-pooler`). Copia la cadena y cambia usuario y contraseña:
   - `DATABASE_URL=postgresql://automatiwork_app:CLAVE_APP@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`
   - `AUTH_DATABASE_URL=postgresql://automatiwork_auth:CLAVE_AUTH@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`

## 3. Archivos (Cloudflare R2)

1. En el panel de Cloudflare → **R2** → **Create bucket** → nombre `automatiwork-archivos`, ubicación **EU**. Deja el acceso público **desactivado**.
2. En R2 → **Manage API tokens** → **Create API token** → permiso **Object Read & Write**, solo para ese bucket.
3. Copia en `.env.local`:
   - `S3_ENDPOINT=https://<ID_DE_CUENTA>.eu.r2.cloudflarestorage.com` (el que muestra Cloudflare)
   - `S3_ACCESS_KEY_ID=` y `S3_SECRET_ACCESS_KEY=` (la clave secreta solo se ve una vez).
   - `S3_REGION=auto` y `S3_BUCKET=automatiwork-archivos` ya vienen puestos.

## 4. Correo (Resend)

1. En <https://resend.com> → **Domains** → añade tu dominio, región **EU (Ireland)**.
2. Añade en tu proveedor de dominio los registros DNS que te indica (SPF, DKIM). Espera a que salga **Verified**.
3. **API Keys** → crea una con permiso "Sending access". Ponla en `RESEND_API_KEY=`.
4. Pon `EMAIL_FROM="AUTOMATIWORK <no-responder@tudominio.es>"` con tu dominio.

## 5. Secreto de sesiones

```powershell
[Convert]::ToBase64String((1..48 | % { Get-Random -Maximum 256 }))
```

Copia el resultado en `BETTER_AUTH_SECRET=`. No lo cambies después (cerraría todas las sesiones).

## 6. Probar en tu ordenador

```powershell
npm run dev
```

Abre <http://localhost:3000>. Con `REGISTRATION_OPEN=false` no se puede crear
cuenta: para crear la tuya, pon temporalmente `REGISTRATION_OPEN=true`, reinicia
(Ctrl+C y `npm run dev` otra vez), regístrate, confirma el correo y vuelve a
ponerlo en `false`.

Para que tu cuenta sea **administradora de la plataforma**:

```powershell
npm run admin:superadmin -- tu-correo@ejemplo.es
```

Resultado esperado: `Listo: esa cuenta ya es administradora de la plataforma.`
(Esa misma cuenta puede crear también su empresa; verá un enlace "Plataforma" en el menú.)

## 7. Publicar en Vercel

1. En <https://vercel.com> → **Add New → Project** → importa `alvaritohipica-dev/automatiwork`.
2. **Production Branch**: `reconstruccion-sin-supabase` (o `main` cuando se fusione).
3. **Region** de funciones: `fra1` (Frankfurt), en Settings → Functions.
4. **Settings → Environment Variables**: añade, marcando **Sensitive**, estas variables con los mismos valores que `.env.local`:
   `DATABASE_URL`, `AUTH_DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `REGISTRATION_OPEN`
   y `APP_URL=https://tu-dominio-final` (con https, sin barra final).
   **No** añadas `DATABASE_URL_MIGRATIONS` a Vercel.
5. **Deploy**. Resultado esperado: estado "Ready" y la web abre la página de inicio.

## 8. Comprobación manual tras publicar (10 minutos)

1. Entra con tu cuenta de gerente → crea la empresa → da de alta un empleado con un DNI válido.
2. Sube un PDF a sus documentos y descárgalo. Sube una foto.
3. Intenta subir un `.pdf` que en realidad sea una imagen renombrada: debe rechazarse.
4. Abre un documento: en la barra del navegador aparece una dirección larga de `r2.cloudflarestorage.com`. Cópiala, espera 2 minutos y ábrela en una ventana privada: debe dar error (el enlace caduca a los 60 segundos).
5. Con otra cuenta de otra empresa, pega la dirección de la ficha del empleado anterior: debe decir que no existe.
6. Entra como administrador en `/admin`: ves la empresa, pero no sus empleados. Suspéndela y comprueba que su gerente ya no puede entrar a `/app`. Reactívala.
7. "He olvidado mi contraseña": llega el correo y el enlace funciona una sola vez.

Si todo esto funciona, la aplicación está lista.

## Actualizaciones futuras

Si una versión nueva trae migraciones, antes de publicar ejecuta en tu ordenador:

```powershell
git pull
npm install
npm run db:migrate
```
