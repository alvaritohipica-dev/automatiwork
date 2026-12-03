# Base de datos: cómo está protegida y cómo se instala

## La idea en una frase

La aplicación se conecta con un usuario **sin permisos propios**. En cada petición
entra, solo durante esa petición, en el rol `aw_authenticated` y le dice a la base
**quién** está pidiendo los datos. Las reglas de la base (RLS) solo devuelven las
filas de la empresa de esa persona. Al acabar la petición, todo se deshace.

## Las tres identidades

| Usuario de base | Para qué | Dónde se usa |
|---|---|---|
| **Propietario** (en Neon, `neondb_owner`) | Crear y cambiar tablas (migraciones) | Solo `npm run db:migrate`, variable `DATABASE_URL_MIGRATIONS`. **Nunca** en Vercel. |
| **`automatiwork_app`** | Conexión de la aplicación | Variable `DATABASE_URL` (Vercel y `.env.local`). |
| **`aw_authenticated`** | Rol sin login con los permisos de negocio | La app entra en él dentro de cada transacción. |

Además, todas las tablas tienen RLS **forzada** (`force row level security`): ni el
propietario de la tabla se la salta. Si una migración crea una tabla sin RLS
forzada, `npm run db:migrate` falla.

Al arrancar, la aplicación comprueba que su usuario de conexión no es superusuario,
no es propietario de nada, no puede saltarse RLS y no hereda permisos. Si algo de
eso falla, **se niega a funcionar**.

## Instalación en Neon (paso a paso)

> Se hará juntos cuando toque publicar. Aquí queda documentado.

1. Crea un proyecto en Neon eligiendo una región de la **UE** (por ejemplo Frankfurt).
2. Copia la cadena de conexión del propietario (`neondb_owner`) y guárdala **solo**
   en tu `.env.local` como `DATABASE_URL_MIGRATIONS`.
3. Aplica las migraciones:
   ```powershell
   npm run db:migrate
   ```
   Resultado esperado: `Listo. Aplicadas: N. Ya estaban: 0.`
4. En el **SQL Editor** de Neon, crea el usuario de la aplicación (cambia la
   contraseña por una larga y aleatoria; no la pegues en ningún chat):
   ```sql
   create role automatiwork_app login password 'CAMBIA_ESTO' noinherit nosuperuser nobypassrls;
   grant aw_authenticated to automatiwork_app;
   grant connect on database neondb to automatiwork_app;
   ```
5. Construye la cadena de `DATABASE_URL` con ese usuario y el **host con `-pooler`**
   que te da Neon, y ponla en `.env.local` y en Vercel (marcada como secreta).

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

Qué demuestran hoy (20 pruebas):

- Cada usuario ve solo los datos de su empresa; uno sin empresa no ve nada.
- No se puede insertar, modificar, borrar ni mover datos hacia otra empresa.
- Sin contexto, la aplicación no ve nada (falla cerrado).
- La identidad no se queda pegada a una conexión reutilizada, ni tras un error.
- 200 peticiones simultáneas de dos empresas no se mezclan nunca.
- Ni el propietario de las tablas se salta las reglas.
- La app rechaza arrancar con un usuario de conexión inseguro.
