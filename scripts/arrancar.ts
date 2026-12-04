/**
 * Arranca la aplicación (npm start).
 *
 * En Railway (detectado por RAILWAY_ENVIRONMENT_ID), antes prepara la base y
 * el entorno (ver db/railway.ts) y arranca Next.js SIN la cuenta de base de
 * datos con todos los poderes. Fuera de Railway, arranca Next.js tal cual.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { prepareRailway, RailwaySetupError, type Env } from "../db/railway.ts";

const log = (msg: string) => console.log(`[arranque] ${msg}`);
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

let env: Env = process.env;
let promoteAdmin: (() => Promise<boolean>) | undefined;

if (process.env.RAILWAY_ENVIRONMENT_ID) {
  try {
    const setup = await prepareRailway(process.env, log);
    env = setup.env;
    promoteAdmin = setup.promoteAdmin;
  } catch (error) {
    // Solo el mensaje: nunca direcciones ni claves.
    const msg = error instanceof RailwaySetupError ? error.message : error instanceof Error ? error.message : "desconocido";
    console.error(`[arranque] No se pudo preparar la aplicación: ${msg}`);
    process.exit(1);
  }
}

const child = spawn(process.execPath, [nextBin, "start", "-H", "0.0.0.0"], { env: env as NodeJS.ProcessEnv, stdio: "inherit" });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  if (signal) log(`la aplicación se detuvo (${signal}).`);
  process.exit(code ?? 1);
});

// Cuando el administrador (ADMIN_EMAIL) haya creado y confirmado su cuenta,
// se le da el permiso de administrador de la plataforma, sin reiniciar nada.
// Se comprueba cada 20 s durante 2 horas como mucho (en el plan gratuito de
// Railway, consultar la base sin parar impediría que la app "durmiera").
if (promoteAdmin) {
  const INTERVAL_MS = 20_000;
  const MAX_ATTEMPTS = (2 * 60 * 60 * 1000) / INTERVAL_MS;
  let attempts = 0;
  const tryPromote = async () => {
    attempts += 1;
    try {
      if (await promoteAdmin!()) return;
    } catch {
      log("no se pudo comprobar el administrador; se reintentará.");
    }
    if (attempts >= MAX_ATTEMPTS) {
      log("ADMIN_EMAIL aún no tiene cuenta confirmada. Se volverá a comprobar en el próximo arranque.");
      return;
    }
    setTimeout(tryPromote, INTERVAL_MS).unref();
  };
  void tryPromote();
}
