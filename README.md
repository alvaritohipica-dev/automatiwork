# AUTOMATIWORK

SaaS multiempresa de gestión de personal para empresas de España.
Reconstrucción **sin Supabase**: Next.js 16 + TypeScript + Tailwind 4, PostgreSQL (Neon, UE),
Better Auth, Cloudflare R2 y Resend. Pensado para Vercel.

## Estado

| Parte | Estado |
|---|---|
| Base del proyecto (Next.js 16, TypeScript estricto, Tailwind 4) | Hecho |
| Aislamiento entre empresas en la base de datos (rol sin privilegios, RLS forzada, contexto por petición) + 20 pruebas | Hecho |
| Migraciones SQL con control de cambios | Hecho |
| Comprobaciones automáticas en GitHub | Hecho (se activan al subir a GitHub) |
| Inicio de sesión (Better Auth) | Pendiente |
| Archivos (R2) y correo (Resend) | Pendiente |
| Funciones de las fases 1–4 | Pendiente: necesita el código antiguo como referencia |

## Comandos

```powershell
npm install
npm run check      # tipos + lint + pruebas unitarias
npm run build
npm run db:test    # pruebas de base de datos (necesita PostgreSQL de pruebas; GitHub las ejecuta solo)
npm run db:migrate # aplica migraciones (necesita DATABASE_URL_MIGRATIONS)
```

## Documentación

- [`docs/BASE_DE_DATOS.md`](docs/BASE_DE_DATOS.md): cómo está protegida la base y cómo se instala en Neon.
- Variables de entorno: ver [`.env.example`](.env.example). Los valores reales solo en `.env.local` y en Vercel.
