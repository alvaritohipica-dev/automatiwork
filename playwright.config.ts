import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de extremo a extremo (navegador real contra la aplicación).
 * Requisitos: la app corriendo en E2E_BASE_URL con DEV_MAIL_DIR = E2E_MAIL_DIR,
 * y E2E_OWNER_DATABASE_URL para nombrar a un superadmin de prueba.
 * Ver docs/PRUEBAS.md.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
