# Poner AUTOMATIWORK en marcha con Railway (desde el iPhone)

Todo desde **Safari**. Solo necesitas **dos cuentas**: Railway y Resend.
Tiempo: unos 30 minutos.

> **Reglas de oro**
> - La única clave que vas a copiar es la de Resend. Pégala solo en Railway, nunca en un chat.
> - Si algo no sale como dice aquí, haz una **captura de pantalla** y mándamela (que no se vea la clave).
> - Si una web se ve rara en el móvil: en Safari toca **aA** → **Solicitar sitio web de escritorio**.

**Coste:** el plan **gratuito** de Railway no pide tarjeta e incluye 5 $ de uso al mes
(base de datos, app y archivos hasta 10 GB). La app se "duerme" tras unos minutos
sin uso y tarda unos segundos en despertar. Para clientes reales conviene el plan
Hobby (5 $/mes), que no se duerme.

---

## 1. Correo (Resend)

1. Abre <https://resend.com> y crea una cuenta **con tu correo**.
2. Menú **API Keys** → **Create API Key** → nombre `automatiwork`, permiso **Sending access** → **Add**.
3. Copia la clave (empieza por `re_`) y guárdala en la app **Contraseñas** del iPhone como `AW Resend`.

> Sin dominio propio, Resend solo deja enviar correos **a tu propio correo**.
> Para probar es suficiente. Para clientes reales hará falta un dominio (lo vemos juntos).

## 2. Crear el proyecto en Railway

1. Abre <https://railway.com> → **Sign in** → **GitHub** → acepta.
2. **New Project** → **Deploy from GitHub repo** → elige `automatiwork`.
   Si no aparece: **Configure GitHub App** → da acceso al repositorio `automatiwork` → vuelve.
3. Se crea una caja llamada `automatiwork` y empieza a construir. **Puede fallar la primera vez: es normal**, aún le faltan piezas.

## 3. Añadir la base de datos

En el proyecto (el "lienzo" con cajas): **+ Create** (o **+ New**) → **Database** → **PostgreSQL**.
Aparece una caja llamada **Postgres**. No hay que tocar nada más.

## 4. Añadir el almacén de archivos

**+ Create** → **Bucket** → región **EU West (Amsterdam)** si la ofrece →
en el nombre escribe exactamente `archivos` → **Create**.

## 5. Variables de la app

1. Toca la caja **automatiwork** → pestaña **Variables** → **Raw Editor**.
2. Pega este bloque tal cual:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
ENDPOINT=${{archivos.ENDPOINT}}
BUCKET=${{archivos.BUCKET}}
ACCESS_KEY_ID=${{archivos.ACCESS_KEY_ID}}
SECRET_ACCESS_KEY=${{archivos.SECRET_ACCESS_KEY}}
REGION=${{archivos.REGION}}
ADMIN_EMAIL=tu-correo@ejemplo.es
RESEND_API_KEY=pega-aqui-tu-clave
```

3. Cambia solo las **dos últimas líneas**:
   - `ADMIN_EMAIL=` tu correo (el mismo de Resend).
   - `RESEND_API_KEY=` la clave `AW Resend`.
4. **Update Variables** (o **Save**).

Las líneas con `${{…}}` las rellena Railway sola: conectan la app con la base y el almacén.
Las contraseñas internas y el secreto de sesiones los genera la app ella sola.

## 6. Darle una dirección web

Caja **automatiwork** → **Settings** → **Networking** → **Generate Domain**.
Si pregunta un puerto, deja el que propone. Te dará algo como
`automatiwork-production.up.railway.app`.

## 7. Publicar

Arriba aparecerá un botón **Deploy** (o **Apply changes**): tócalo.
Espera 3–5 minutos. En la caja **automatiwork** → **Deployments** debe salir **Active** / **Success**.

Si entras en **View logs**, al arrancar verás:

```
[arranque] Base de datos: instalando o actualizando tablas…
[arranque] Base de datos: usuarios de la aplicación comprobados.
✓ Ready
```

## 8. Entra y prueba

1. Abre tu dirección (paso 6) en Safari → **Crear una cuenta** con **tu correo** (el de `ADMIN_EMAIL`).
2. Te llega un correo de AUTOMATIWORK: ábrelo, toca el enlace y luego el botón **Confirmar**.
3. Entra con tu correo y contraseña. Crea tu empresa, da de alta un empleado, sube un PDF y una foto.
4. En menos de un minuto tu cuenta pasa a ser **administradora de la plataforma**: sal y vuelve a entrar y verás **Plataforma** en el menú.

Nadie más puede crear cuenta: el registro solo está abierto para tu correo.
Cuando quieras abrirlo a otros, añade la variable `REGISTRATION_OPEN=true`
(mejor cuando los textos legales estén completos).

---

## Si algo falla

| Lo que ves | Qué hacer |
|---|---|
| En **View logs**: `Falta la base de datos…` | Revisa que existe la caja **Postgres** y la línea `DATABASE_URL` del paso 5 |
| `Faltan los datos del almacén de archivos…` | Revisa que el bucket se llama exactamente `archivos` y las líneas del paso 5 |
| `La aplicación no tiene dirección pública…` | Haz el paso 6 y vuelve a publicar |
| No llega el correo | Usa el mismo correo que tu cuenta de Resend. Mira en **View logs** si sale `resend` |
| La web tarda en abrir | Plan gratuito: estaba dormida. Espera 10–20 segundos y recarga |

Si después de cambiar algo no se actualiza: caja **automatiwork** → **Deployments** → **⋯** → **Redeploy**.

## Cómo se actualiza

Cada vez que se mejora el código en GitHub, Railway lo publica solo. Si la mejora
trae cambios en la base de datos, se aplican solos al arrancar.
