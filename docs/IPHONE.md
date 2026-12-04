# Poner AUTOMATIWORK en marcha solo con un iPhone (alternativa con Neon, R2 y Vercel)

> **Recomendado:** la guía de Railway, [`RAILWAY.md`](RAILWAY.md), es más corta y solo
> necesita dos cuentas. Esta guía queda como alternativa.

Todo se hace desde **Safari**. Tiempo: 1–2 horas la primera vez.
Si un paso no sale como dice aquí, para y haz una **captura de pantalla**.

> **Reglas de oro**
> - Las contraseñas y claves solo se pegan en **GitHub (Secrets)** y en **Vercel (Sensitive)**. Nunca en un chat, un correo ni una nota compartida.
> - Guárdalas en la app **Contraseñas** del iPhone, cada una con un nombre claro.
> - Si alguna web se ve rara o le faltan botones en el móvil: en Safari toca **aA** (en la barra de dirección) → **Solicitar sitio web de escritorio**.

Para probar sin dominio propio, el correo saldrá de una dirección de pruebas de
Resend y **solo llegará a tu propio correo** (el de tu cuenta de Resend). Usa ese
correo para registrarte.

---

## 1. Prepara 4 contraseñas

En la app **Contraseñas** → **+** → en "Contraseña", acepta la **contraseña segura**
que propone el iPhone (tiene la forma `abcdef-ABCde1-ghijkl`). Crea estas cuatro, con estos nombres:

| Nombre en tu app Contraseñas | Para qué |
|---|---|
| `AW clave app` | Usuario de la aplicación en la base de datos |
| `AW clave auth` | Usuario del inicio de sesión en la base de datos |
| `AW secreto 1` y `AW secreto 2` | Juntas forman el secreto de las sesiones |

Si no te propone ninguna, invéntalas: **al menos 20 caracteres**, solo letras,
números y guiones, sin palabras reales, y todas distintas.

## 2. Base de datos (Neon)

1. Entra en <https://console.neon.tech> y crea una cuenta.
2. **Create project** → nombre `automatiwork`, **Region: AWS Europe Central 1 (Frankfurt)**, Postgres 16 o superior → **Create**.
3. Toca **Connect**. Desactiva **Connection pooling**. Copia la dirección completa
   (empieza por `postgresql://neondb_owner:`). Guárdala en Contraseñas como `AW base propietario`.
4. Vuelve a **Connect**, **activa** Connection pooling (la dirección lleva `-pooler`) y cópiala también.
   Guárdala como `AW base pooler`. La usarás en el paso 6.

## 3. Secretos en GitHub

1. Abre <https://github.com/alvaritohipica-dev/automatiwork> (con tu sesión iniciada).
2. **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
   Crea estos cuatro (nombre exacto, en mayúsculas):

| Name | Secret |
|---|---|
| `DATABASE_URL_MIGRATIONS` | La dirección `AW base propietario` |
| `APP_DB_PASSWORD` | `AW clave app` |
| `AUTH_DB_PASSWORD` | `AW clave auth` |
| `SUPERADMIN_EMAIL` | Tu correo (el mismo de tu cuenta de Resend) |

> El repositorio es **público**: cualquiera puede ver el código, pero **nadie** puede ver los secretos, ni siquiera tú después de guardarlos.

## 4. Botón: instalar la base de datos

1. En GitHub → pestaña **Actions** → en la lista, **Instalar o actualizar la base de datos**.
2. **Run workflow** → **Run workflow** (verde).
3. Espera 1–2 minutos y recarga. Resultado esperado: un **✓ verde**. Si entras, al final pone:
   `Comprobado: automatiwork_app y automatiwork_auth se conectan y son seguros.`

Si sale una **✗ roja**, abre la ejecución, haz captura del error y mándamela.

## 5. Archivos (Cloudflare R2)

1. <https://dash.cloudflare.com> → crea cuenta → menú **R2 Object Storage**.
   (Cloudflare puede pedir una tarjeta para activar R2; con poco uso no cobra.)
2. **Create bucket** → nombre `automatiwork-archivos`, ubicación **Europe (EU)** si la ofrece → **Create**. No actives el acceso público.
3. Dentro del bucket → **Settings** → copia la dirección **S3 API**. Quítale el final `/automatiwork-archivos`.
   Guárdala como `AW R2 endpoint` (queda así: `https://xxxxxxxx.eu.r2.cloudflarestorage.com` o sin `.eu`).
4. Vuelve a R2 → **Manage API tokens** → **Create API token** → permiso **Object Read & Write**, solo para `automatiwork-archivos` → **Create**.
5. Copia **Access Key ID** y **Secret Access Key** (esta solo se ve una vez). Guárdalas como `AW R2 key id` y `AW R2 secret`.

## 6. Correo (Resend)

1. <https://resend.com> → crea cuenta **con tu correo** (el del paso 3).
2. **API Keys** → **Create API Key** → permiso **Sending access** → copia la clave (empieza por `re_`). Guárdala como `AW Resend`.

## 7. Las direcciones de la base para Vercel

En **Notas** (una nota que borrarás al acabar), pega `AW base pooler`. Tiene esta forma:

```
postgresql://neondb_owner:XXXXXXXX@ep-algo-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
```

Haz **dos copias** y cambia solo lo que va entre `//` y `@`:

- Copia 1: `automatiwork_app:` + `AW clave app` → será `DATABASE_URL`
- Copia 2: `automatiwork_auth:` + `AW clave auth` → será `AUTH_DATABASE_URL`

Ejemplo de cómo queda la 1: `postgresql://automatiwork_app:abcdef-ABCde1-ghijkl@ep-algo-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require`

## 8. Publicar en Vercel

1. <https://vercel.com> → **Continue with GitHub** → **Add New… → Project** → **Import** `automatiwork`.
2. Antes de pulsar Deploy, abre **Environment Variables** y añade (marca **Sensitive** en cada una si aparece la opción):

| Name | Value |
|---|---|
| `DATABASE_URL` | Copia 1 del paso 7 |
| `AUTH_DATABASE_URL` | Copia 2 del paso 7 |
| `BETTER_AUTH_SECRET` | `AW secreto 1` y `AW secreto 2` pegadas seguidas, sin espacio |
| `APP_URL` | `https://automatiwork.vercel.app` (lo revisamos en el punto 4) |
| `REGISTRATION_OPEN` | `true` (solo mientras pruebas) |
| `RESEND_API_KEY` | `AW Resend` |
| `EMAIL_FROM` | `AUTOMATIWORK <onboarding@resend.dev>` |
| `S3_ENDPOINT` | `AW R2 endpoint` |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | `automatiwork-archivos` |
| `S3_ACCESS_KEY_ID` | `AW R2 key id` |
| `S3_SECRET_ACCESS_KEY` | `AW R2 secret` |

3. **Deploy**. Espera a que salga **Congratulations** o el estado **Ready**.
4. Mira la dirección que te ha dado Vercel (en **Domains**). Si **no** es exactamente
   `https://automatiwork.vercel.app`, ve a **Settings → Environment Variables**, cambia
   `APP_URL` por la tuya (con `https://`, sin barra al final) y luego
   **Deployments → ⋯ → Redeploy**.
5. Ya puedes borrar la nota del paso 7.

## 9. Entra y prueba

1. Abre tu dirección de Vercel en Safari → **Crear cuenta** con tu correo.
2. Te llega un correo: ábrelo y pulsa **Confirmar** (y luego el botón de la página).
3. Entra, crea tu empresa, da de alta un empleado, sube un PDF y una foto desde el carrete.

Para ser **administrador de la plataforma**: en GitHub → **Actions** →
**Administrador de la plataforma** → **Run workflow** → acción `nombrar` → **Run workflow**.
Cuando salga ✓ verde, sal de la aplicación y vuelve a entrar: verás **Plataforma** en el menú.

## 10. Al terminar de probar: cierra el registro

En Vercel → **Settings → Environment Variables** → `REGISTRATION_OPEN` = `false` →
**Deployments → ⋯ → Redeploy**. Así nadie más puede crearse una cuenta.

---

## Si algo falla

| Lo que ves | Qué suele ser |
|---|---|
| ✗ roja en "Instalar…" con "Falta la variable…" | Un secreto del paso 3 está mal escrito o falta |
| ✗ roja con "no vale: entre 20 y 100 caracteres…" | La contraseña es corta o tiene símbolos no permitidos |
| La web dice "Application error" | Una variable de Vercel está mal: revisa nombres y valores del paso 8 |
| No llega el correo | Te registraste con un correo distinto al de tu cuenta de Resend |

En cualquier caso: captura de pantalla y me la mandas (sin que se vea ninguna clave).
