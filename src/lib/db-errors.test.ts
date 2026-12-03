import { describe, expect, it } from "vitest";
import { mapDbError } from "./db-errors";

describe("traducción de errores de base de datos", () => {
  it("usa el nombre de la restricción y el campo", () => {
    expect(mapDbError({ code: "23505", constraint_name: "employees_document_unique", message: "duplicate key value violates…" })).toEqual({
      field: "documentNumber",
      message: "Ya hay un empleado con ese documento en tu empresa.",
    });
  });

  it("reconoce errores propios por mensaje", () => {
    expect(mapDbError({ code: "P0001", message: "already_member" }).message).toBe("Tu cuenta ya pertenece a una empresa.");
  });

  it("los permisos denegados dan un mensaje genérico de permiso", () => {
    expect(mapDbError({ code: "42501", message: "new row violates row-level security policy" }).message).toBe(
      "No tienes permiso para hacer esto.",
    );
  });

  it("nunca devuelve el texto original de la base de datos", () => {
    const r = mapDbError({ code: "XX000", message: "internal: relation public.secret does not exist" });
    expect(r.message).not.toContain("relation");
    expect(mapDbError(new Error("boom")).message).not.toContain("boom");
  });

  it("todas las restricciones con nombre de las migraciones tienen traducción", async () => {
    const { readdir, readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.join(process.cwd(), "db", "migrations");
    const sql = (await Promise.all((await readdir(dir)).map((f) => readFile(path.join(dir, f), "utf8")))).join("\n");
    const names = [...sql.matchAll(/constraint\s+((?:organizations|employees|employee_documents)_[a-z_]+)/g)].map((m) => m[1]);
    const missing = names.filter((n) => mapDbError({ code: "23514", constraint_name: n }).message.startsWith("No se ha podido"));
    // Estas cuatro son internas (las genera el servidor, nunca el usuario).
    expect(missing.sort()).toEqual(
      ["employee_documents_path_check", "employee_documents_status_check", "employee_documents_storage_path_key", "employees_org_id_key"].sort(),
    );
  });
});
