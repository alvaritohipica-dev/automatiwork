# AUTOMATIWORK

SaaS multiempresa de gestión de personal para empresas de España.
Reconstruido desde cero **sin Supabase**: Next.js 16 + TypeScript + Tailwind 4,
PostgreSQL, Better Auth, almacén de archivos S3 y Resend (correo).

**Forma recomendada de publicarla: Railway** (base de datos, archivos y web en una
sola cuenta) + Resend. Guía para hacerlo desde el iPhone: [`docs/RAILWAY.md`](docs/RAILWAY.md).
También funciona con Neon + Cloudflare R2 + Vercel ([`docs/PUBLICAR.md`](docs/PUBLICAR.md)).

## Qué hace hoy

| Parte | Estado |
|---|---|
| Cuentas: registro (cerrado por defecto), confirmación de correo, entrada, recuperar y cambiar contraseña, cerrar sesión | Hecho y probado |
| Empresas: alta de empresa por su gerente, datos de la empresa, actividad reciente | Hecho y probado |
| Empleados: alta, edición, baja, búsqueda (sin tildes), validación de DNI/NIE | Hecho y probado |
| Documentos y foto del empleado: privados, enlaces de 60 s, comprobación de tipo real del archivo | Hecho y probado |
| Panel de la plataforma (superadmin): lista de empresas, suspender y reactivar, sin ver datos del personal | Hecho y probado |
| Aislamiento entre empresas (en la aplicación **y** en la base de datos) | Hecho y probado |
| Textos legales | **Borrador** con huecos `[ASÍ]` que hay que completar |

## Comandos

```powershell
npm install
npm run dev            # la aplicación en http://localhost:3000
npm start              # arranca la versión compilada (en Railway, además prepara la base)
npm run check          # tipos + lint + pruebas unitarias
npm run build          # compila como en producción
npm run db:migrate     # instala/actualiza la base (usa DATABASE_URL_MIGRATIONS)
npm run db:usuarios    # crea los usuarios de la app y comprueba que son seguros
npm run admin:superadmin -- correo@ejemplo.es   # nombra al administrador de la plataforma
npm run db:test        # pruebas de base de datos (necesitan PostgreSQL de pruebas)
npm run e2e            # pruebas en navegador (necesitan el entorno de pruebas)
```

Las pruebas de base de datos y de navegador **las ejecuta GitHub solo** en cada
cambio (`.github/workflows/ci.yml`). En tu Windows no hace falta lanzarlas.

Botones manuales en GitHub (pestaña **Actions**): **Instalar o actualizar la base de datos**
y **Administrador de la plataforma**. Usan los secretos del repositorio; ver `docs/IPHONE.md`.

## Documentación

- [`docs/RAILWAY.md`](docs/RAILWAY.md): **recomendado**. Puesta en marcha con Railway desde el iPhone (2 cuentas).
- [`docs/PUBLICAR.md`](docs/PUBLICAR.md): alternativa con Neon, Cloudflare R2 y Vercel, desde un ordenador.
- [`docs/IPHONE.md`](docs/IPHONE.md): esa misma alternativa solo con un iPhone, usando los botones de GitHub.
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): cómo está construida y qué reglas de seguridad cumple.
- [`docs/BASE_DE_DATOS.md`](docs/BASE_DE_DATOS.md): usuarios de base de datos, RLS y cómo escribir consultas.
- [`docs/PRUEBAS.md`](docs/PRUEBAS.md): qué se prueba, qué se ha comprobado y qué **no**.
- [`.env.example`](.env.example): todas las variables explicadas. Los valores reales solo en `.env.local`, en los *Secrets* de GitHub (solo los de los botones) y en Vercel marcados como "Sensitive"; nunca en el código.
