/**
 * Recorrido completo de la aplicación en un navegador real, incluida la prueba
 * más importante: una empresa no puede ver NADA de otra.
 */
import postgres from "postgres";
import { expect, test, type Page } from "@playwright/test";
import {
  addEmployee,
  confirmEmail,
  EXE_BYTES,
  newPerson,
  PASSWORD,
  PDF_BYTES,
  PNG_BYTES,
  readyManager,
  relative,
  signIn,
  signUp,
  uniqueEmail,
  waitForMail,
} from "./helpers";

test.describe.configure({ mode: "serial" });

let managerA: Page;
let emailA = "";
let employeeId = "";
let documentUrl = "";
// Nombre único por ejecución: la base de pruebas puede conservar empresas anteriores.
const COMPANY_A = `Talleres Ábside ${Date.now().toString(36)} SL`;

test("registro: no se puede entrar sin confirmar el correo", async ({ browser }) => {
  const page = await (await newPerson(browser)).newPage();
  const email = uniqueEmail("sinconfirmar");
  await signUp(page, "Persona Sin Confirmar", email);
  await signIn(page, email);
  await expect(page.getByText("Tu correo aún no está confirmado")).toBeVisible();
  await page.context().close();
});

test("registro con un correo ya usado da el mismo mensaje (no revela cuentas)", async ({ browser }) => {
  const page = await (await newPerson(browser)).newPage();
  const email = uniqueEmail("repetido");
  await signUp(page, "Primera Vez", email);
  await signUp(page, "Segunda Vez", email); // misma pantalla de "Revisa tu correo"
  await waitForMail(email, "Intento de registro");
  await page.context().close();
});

test("alta de gerente y empresa", async ({ browser }) => {
  managerA = await (await newPerson(browser)).newPage();
  emailA = await readyManager(managerA, "a", COMPANY_A);
  await expect(managerA.getByText("Empieza dando de alta a tu equipo")).toBeVisible();
});

test("alta de empleado con validación de DNI", async () => {
  const page = managerA;
  await page.goto("/app/empleados/nuevo");
  await page.locator('input[name="firstName"]').fill("José");
  await page.getByLabel("Apellidos").fill("Núñez Pérez");
  await page.getByLabel("Número de documento").fill("12345678A");
  await page.getByLabel("Fecha de alta").fill("2024-03-01");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.getByText("El DNI no es válido")).toBeVisible();
  // Los datos escritos se conservan tras el error.
  await expect(page.locator('input[name="firstName"]')).toHaveValue("José");

  await page.getByLabel("Número de documento").fill("12345678Z");
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await expect(page.getByText("Empleado dado de alta.")).toBeVisible();
  employeeId = page.url().split("?")[0].split("/").pop()!;
  await expect(page.getByRole("heading", { name: "José Núñez Pérez" })).toBeVisible();
});

test("búsqueda sin tildes", async () => {
  await managerA.goto("/app/empleados?q=jose nunez");
  await expect(managerA.getByRole("link", { name: "Núñez Pérez, José" }).first()).toBeVisible();
  await managerA.goto("/app/empleados?q=nadie-se-llama-asi");
  await expect(managerA.getByText("No hay empleados que coincidan")).toBeVisible();
});

test("documentos: subida, rechazo de archivos falsos y descarga firmada", async () => {
  const page = managerA;
  await page.goto(`/app/empleados/${employeeId}`);

  await page.getByLabel("Título").fill("Programa disfrazado");
  await page.getByLabel("Archivo").setInputFiles({ name: "factura.pdf", mimeType: "application/pdf", buffer: EXE_BYTES });
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(page.getByText("El contenido del archivo no coincide con su extensión").first()).toBeVisible();

  await page.getByLabel("Título").fill("Contrato 2024");
  await page.getByLabel("Archivo").setInputFiles({ name: "Contrato firmado.pdf", mimeType: "application/pdf", buffer: PDF_BYTES });
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(page.getByText("Documento guardado.")).toBeVisible();
  await expect(page.getByText("Contrato 2024")).toBeVisible();

  documentUrl = (await page.getByRole("link", { name: "Descargar" }).getAttribute("href"))!;
  const res = await page.request.get(documentUrl, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const signed = res.headers()["location"];
  expect(signed).toContain("X-Amz-Expires=60");
  const file = await page.request.get(signed);
  expect(Buffer.from(await file.body()).equals(PDF_BYTES)).toBe(true);

  // Borrar pide confirmación; al cancelar no se borra.
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Borrar Contrato 2024" }).click();
  await expect(page.getByText("Contrato 2024")).toBeVisible();
  // Un segundo documento para probar el borrado real.
  await page.getByLabel("Título").fill("Para borrar");
  await page.getByLabel("Archivo").setInputFiles({ name: "b.pdf", mimeType: "application/pdf", buffer: PDF_BYTES });
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(page.getByText("Para borrar")).toBeVisible();
  const toDelete = (await page.locator("li", { hasText: "Para borrar" }).getByRole("link", { name: "Descargar" }).getAttribute("href"))!;
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Borrar Para borrar" }).click();
  await expect(page.getByText("Documento borrado.")).toBeVisible();
  expect((await page.request.get(toDelete, { maxRedirects: 0 })).status()).toBe(404);
});

test("foto del empleado privada", async () => {
  const page = managerA;
  await page.goto(`/app/empleados/${employeeId}`);
  await page.getByLabel("Cambiar foto").setInputFiles({ name: "cara.png", mimeType: "image/png", buffer: PNG_BYTES });
  await page.getByRole("button", { name: "Guardar foto" }).click();
  await expect(page.getByText("Foto actualizada.")).toBeVisible();
  const img = await page.request.get(`/app/empleados/${employeeId}/foto`);
  expect(img.status()).toBe(200);
  expect(img.headers()["content-type"]).toBe("image/png");
  expect(img.headers()["cache-control"]).toContain("no-store");
});

test("AISLAMIENTO: otra empresa no ve nada de la primera", async ({ browser }) => {
  const other = await (await newPerson(browser)).newPage();
  await readyManager(other, "b", "Otra Empresa SL");

  // Su lista está vacía.
  await other.goto("/app/empleados");
  await expect(other.getByText("Todavía no hay empleados.")).toBeVisible();
  await other.goto("/app/empleados?q=jose");
  await expect(other.getByText("No hay empleados que coincidan")).toBeVisible();

  // Ni la ficha, ni la edición, ni el documento, ni la foto, aun sabiendo las direcciones.
  for (const url of [`/app/empleados/${employeeId}`, `/app/empleados/${employeeId}/editar`]) {
    const r = await other.goto(url);
    expect(r?.status()).toBe(404);
  }
  expect((await other.request.get(documentUrl, { maxRedirects: 0 })).status()).toBe(404);
  expect((await other.request.get(`/app/empleados/${employeeId}/foto`)).status()).toBe(404);

  // Sin sesión: a la página de acceso, y las descargas no se sirven.
  const anon = await (await newPerson(browser)).newPage();
  await anon.goto(`/app/empleados/${employeeId}`);
  await expect(anon).toHaveURL(/\/entrar\?next=/);
  expect((await anon.request.get(documentUrl, { maxRedirects: 0 })).status()).toBe(307);
  await anon.context().close();
  await other.context().close();
});

test("recuperación de contraseña: mensaje neutro y cambio real", async ({ browser }) => {
  const page = await (await newPerson(browser)).newPage();
  await page.goto("/recuperar-contrasena");
  await page.getByLabel("Correo electrónico").fill(uniqueEmail("no-existe"));
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  const neutral = "Si existe una cuenta con ese correo";
  await expect(page.getByText(neutral)).toBeVisible();

  const before = Date.now();
  await page.getByLabel("Correo electrónico").fill(emailA);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText(neutral)).toBeVisible();
  const mail = await waitForMail(emailA, "Restablece tu contraseña", before);

  await page.goto(relative(mail.link));
  const newPassword = "otra-frase-nueva-2025";
  await page.getByLabel("Contraseña nueva").fill(newPassword);
  await page.getByLabel("Repite la contraseña").fill(newPassword);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByText("Contraseña cambiada.")).toBeVisible();

  await signIn(page, emailA, PASSWORD);
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  await signIn(page, emailA, newPassword);
  await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();

  // Restablecer cerró la sesión anterior del gerente.
  await managerA.goto("/app");
  await expect(managerA).toHaveURL(/\/entrar/);
  managerA = page;
  // El enlace no se puede reutilizar.
  const again = await (await newPerson(browser)).newPage();
  await again.goto(relative(mail.link));
  await again.getByLabel("Contraseña nueva").fill("tercera-frase-2026");
  await again.getByLabel("Repite la contraseña").fill("tercera-frase-2026");
  await again.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(again.getByText("El enlace no es válido o ha caducado")).toBeVisible();
  await again.context().close();
});

test("superadmin: ve empresas pero no personal, y puede suspender", async ({ browser }) => {
  const ownerUrl = process.env.E2E_OWNER_DATABASE_URL;
  test.skip(!ownerUrl, "Falta E2E_OWNER_DATABASE_URL");
  const page = await (await newPerson(browser)).newPage();
  const email = uniqueEmail("admin");
  await signUp(page, "Admin Plataforma", email);
  await confirmEmail(page, email);
  const sql = postgres(ownerUrl!, { max: 1, onnotice: () => {} });
  await sql`select app.set_superadmin(${email}, true)`;
  await sql.end();

  page.on("dialog", (d) => d.accept());
  await signIn(page, email);
  await expect(page).toHaveURL(/\/admin/);
  const card = page.locator("li", { hasText: COMPANY_A });
  await expect(card).toContainText("1 empleado");
  // No puede abrir fichas de personal.
  expect((await page.goto(`/app/empleados/${employeeId}`))?.url()).toMatch(/\/admin/);

  await card.getByRole("button", { name: "Suspender" }).click();
  await expect(card.getByText("Suspendida")).toBeVisible();
  await managerA.goto("/app/empleados");
  await expect(managerA.getByRole("heading", { name: "Acceso suspendido" })).toBeVisible();
  expect((await managerA.request.get(documentUrl, { maxRedirects: 0 })).status()).toBe(401);

  await card.getByRole("button", { name: "Reactivar" }).click();
  await expect(card.getByText("Suspendida")).toHaveCount(0);
  await managerA.goto("/app/empleados");
  await expect(managerA.getByRole("heading", { name: "Empleados" })).toBeVisible();
  await page.context().close();
});

test("móvil: las pantallas principales no se desbordan", async ({ browser }) => {
  const page = await (await newPerson(browser, { mobile: true })).newPage();
  await readyManager(page, "movil", "Empresa Con Nombre Bastante Largo Para Móvil SL");
  const id = await addEmployee(page, { firstName: "Maximiliano", lastName: "Fernández de la Torre-Villalobos", dni: "00000000T" });
  for (const url of ["/app", "/app/empleados", `/app/empleados/${id}`, `/app/empleados/${id}/editar`, "/app/empresa", "/app/cuenta"]) {
    await page.goto(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `desbordamiento horizontal en ${url}`).toBeLessThanOrEqual(0);
  }
  await page.context().close();
});
