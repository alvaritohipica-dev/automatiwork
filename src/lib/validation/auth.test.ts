import { describe, expect, it } from "vitest";
import { changePasswordSchema, fieldErrors, passwordSchema, signUpSchema } from "./auth";

describe("contraseña", () => {
  it("exige al menos 10 caracteres", () => {
    expect(passwordSchema.safeParse("123456789").success).toBe(false);
    expect(passwordSchema.safeParse("1234567890").success).toBe(true);
  });
  it("limita a 72 bytes, no a 72 caracteres", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(73)).success).toBe(false);
    // "ñ" ocupa 2 bytes: 37 eñes = 74 bytes aunque sean 37 caracteres.
    expect(passwordSchema.safeParse("ñ".repeat(36)).success).toBe(true);
    expect(passwordSchema.safeParse("ñ".repeat(37)).success).toBe(false);
  });
});

describe("registro", () => {
  const ok = {
    name: "Ana Ruiz",
    email: "  ANA@Ejemplo.ES ",
    password: "contraseña-segura",
    passwordConfirm: "contraseña-segura",
    acceptTerms: "on",
  };
  it("normaliza el correo", () => {
    const r = signUpSchema.safeParse(ok);
    expect(r.success && r.data.email).toBe("ana@ejemplo.es");
  });
  it("exige que las contraseñas coincidan", () => {
    const r = signUpSchema.safeParse({ ...ok, passwordConfirm: "otra-distinta" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).passwordConfirm).toBe("Las contraseñas no coinciden.");
  });
  it("exige aceptar las condiciones", () => {
    const { acceptTerms: _omit, ...rest } = ok;
    void _omit;
    expect(signUpSchema.safeParse(rest).success).toBe(false);
  });
});

describe("cambio de contraseña", () => {
  it("la nueva debe ser distinta de la actual", () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: "misma-contraseña",
      password: "misma-contraseña",
      passwordConfirm: "misma-contraseña",
    });
    expect(r.success).toBe(false);
  });
});
