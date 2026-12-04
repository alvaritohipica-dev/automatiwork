# Pruebas

GitHub las ejecuta todas en cada cambio (`.github/workflows/ci.yml`). Si alguna
falla, el cambio aparece con una ✗ roja.

| Tipo | Comando | Cuántas | Qué cubren |
|---|---|---|---|
| Tipos y estilo | `npm run typecheck`, `npm run lint` | — | TypeScript estricto sin errores, reglas de ESLint |
| Unitarias | `npm test` | 64 | DNI/NIE/CIF, contraseñas, tipos reales de archivo, nombres de descarga, traducción de errores, formularios de empleado |
| Base de datos | `npm run db:test` | 67 | Aislamiento entre empresas, RLS forzada, autoría no falsificable, auditoría inmutable, superadmin sin datos del personal, suspensiones, inicio de sesión real con Better Auth, límite de intentos, arranque en Railway (la app nunca recibe la cuenta con todos los poderes) |
| Navegador (E2E) | `npm run e2e` | 11 | Flujo completo de punta a punta (ver abajo) |

Pruebas E2E (`tests/e2e/flujo-completo.spec.ts`): registro sin confirmar,
correo ya usado sin revelar la cuenta, alta de gerente y empresa, alta de
empleado con DNI, búsqueda sin tildes, documentos (subida, archivo falso
rechazado, descarga firmada), foto privada, **aislamiento entre empresas**,
recuperación de contraseña, superadmin (ve empresas, no personal; suspende) y
pantallas de móvil sin desbordes.

Las pruebas de base y de navegador crean **bases y almacenes temporales** y los
borran. **Nunca** apuntes `TEST_DATABASE_ADMIN_URL` ni las variables de E2E a
servicios con datos reales.

## Qué se ha comprobado

- Todas las pruebas anteriores, en verde, en local y en GitHub.
- Una prueba "a propósito rota": se estropeó el código de identidad por petición y las pruebas lo detectaron.
- Instalación de las migraciones con un propietario **sin** superusuario (como en Neon).
- Revisión visual con capturas en escritorio y móvil.
- Las pruebas de base de datos se ejecutan con PostgreSQL 16, 17 y 18.
- Simulación de Railway en este entorno: compilación de producción, `npm start` con las
  variables con los nombres de Railway, base de datos con superusuario y almacén S3. Se
  comprobó que instala la base, que el proceso de la web **no** tiene la clave del
  propietario, que un desconocido no puede crear cuenta y que `ADMIN_EMAIL` sí.

## Qué **no** se ha comprobado (se verá al publicar)

- Railway real (sus nombres de variables y el arranque se probaron simulados, no en Railway).
- Neon real (incluido su pooler).
- Cloudflare R2 y Railway Buckets reales.
- Envío real con Resend (SPF/DKIM de tu dominio).
- Publicación en Vercel y modo producción de extremo a extremo (las E2E usan `next dev`).
- Funcionamiento en tu Windows.
- Los botones de GitHub con tus secretos reales (su script sí se ejecuta en cada comprobación automática, con una base de pruebas).

La lista de comprobación manual de `docs/PUBLICAR.md` (paso 8) cubre estos puntos.
