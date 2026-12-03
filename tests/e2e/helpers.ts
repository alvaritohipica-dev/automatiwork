import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export const MAIL_DIR = process.env.E2E_MAIL_DIR ?? "";
export const PASSWORD = "una-frase-muy-segura-2024";

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString("hex")}@ejemplo.test`;
}

/** Cada "persona" navega desde una IP distinta (como en la vida real). */
export async function newPerson(browser: Browser, options: { mobile?: boolean } = {}): Promise<BrowserContext> {
  const ip = `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`;
  return browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": ip },
    ...(options.mobile ? { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true } : {}),
  });
}

/** Espera el último correo enviado a `to` con un asunto que contenga `subject`. */
export async function waitForMail(to: string, subject: string, after = 0): Promise<{ link: string }> {
  if (!MAIL_DIR) throw new Error("Falta E2E_MAIL_DIR");
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const files = (await readdir(MAIL_DIR).catch(() => [] as string[])).sort().reverse();
    for (const f of files) {
      const ts = Number(f.split("-")[0]);
      if (ts < after) continue;
      const mail = JSON.parse(await readFile(path.join(MAIL_DIR, f), "utf8")) as { to: string; subject: string; link: string };
      if (mail.to === to && mail.subject.includes(subject)) return mail;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No llegó el correo "${subject}" a ${to}`);
}

export function relative(link: string): string {
  const u = new URL(link);
  return `${u.pathname}${u.search}`;
}

export async function signUp(page: Page, name: string, email: string) {
  await page.goto("/registro");
  await page.getByLabel("Nombre y apellidos").fill(name);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="passwordConfirm"]').fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
}

export async function confirmEmail(page: Page, email: string) {
  const mail = await waitForMail(email, "Confirma tu correo");
  await page.goto(relative(mail.link));
  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(page.getByText("Correo confirmado. Ya puedes entrar.")).toBeVisible();
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/entrar");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function createCompany(page: Page, name: string, taxId = "") {
  await expect(page.getByRole("heading", { name: "Da de alta tu empresa" })).toBeVisible();
  await page.getByLabel("Nombre de la empresa").fill(name);
  if (taxId) await page.getByLabel("NIF / CIF").fill(taxId);
  await page.getByRole("button", { name: "Crear empresa" }).click();
  await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();
}

/** Usuario listo: registrado, confirmado, dentro y con empresa. */
export async function readyManager(page: Page, label: string, company: string) {
  const email = uniqueEmail(label);
  await signUp(page, `Gerente ${label}`, email);
  await confirmEmail(page, email);
  await signIn(page, email);
  await createCompany(page, company);
  return email;
}

export async function addEmployee(page: Page, data: { firstName: string; lastName: string; dni: string }) {
  await page.goto("/app/empleados/nuevo");
  await page.locator('input[name="firstName"]').fill(data.firstName);
  await page.getByLabel("Apellidos").fill(data.lastName);
  await page.getByLabel("Número de documento").fill(data.dni);
  await page.getByLabel("Fecha de alta").fill("2024-03-01");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.getByText("Empleado dado de alta.")).toBeVisible();
  return page.url().split("?")[0].split("/").pop()!;
}

export const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
// PNG de 1x1 píxel válido.
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
export const EXE_BYTES = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
