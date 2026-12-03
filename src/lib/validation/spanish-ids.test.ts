import { describe, expect, it } from "vitest";
import {
  isValidCif,
  isValidDni,
  isValidNie,
  isValidPassport,
  isValidPersonalDocument,
  isValidTaxId,
  normalizeIdNumber,
} from "./spanish-ids";

describe("DNI", () => {
  it.each(["12345678Z", "00000000T", "99999999R", " 12.345.678-z "])("acepta %s", (v) => {
    expect(isValidDni(v)).toBe(true);
  });
  it.each(["12345678A", "1234567Z", "123456789", "ABCDEFGHZ", ""])("rechaza %s", (v) => {
    expect(isValidDni(v)).toBe(false);
  });
});

describe("NIE", () => {
  it.each(["X1234567L", "Y1234567X", "Z1234567R"])("acepta %s", (v) => {
    expect(isValidNie(v)).toBe(true);
  });
  it.each(["X1234567A", "W1234567L", "X123456L"])("rechaza %s", (v) => {
    expect(isValidNie(v)).toBe(false);
  });
});

describe("CIF", () => {
  // Ejemplos calculados con el algoritmo oficial.
  it.each(["B12345674", "A58818501", "Q2826000H", "N0032484H"])("acepta %s", (v) => {
    expect(isValidCif(v)).toBe(true);
  });
  it.each(["B12345675", "Q2826000A", "A5881850J", "I12345674", "B1234567"])("rechaza %s", (v) => {
    expect(isValidCif(v)).toBe(false);
  });
});

describe("NIF de empresa", () => {
  it("acepta CIF, DNI y NIE", () => {
    expect(isValidTaxId("B12345674")).toBe(true);
    expect(isValidTaxId("12345678Z")).toBe(true);
    expect(isValidTaxId("X1234567L")).toBe(true);
    expect(isValidTaxId("12345678A")).toBe(false);
  });
});

describe("pasaporte y documento personal", () => {
  it("valida pasaportes por formato", () => {
    expect(isValidPassport("PAA123456")).toBe(true);
    expect(isValidPassport("AB1")).toBe(false);
  });
  it("elige la regla por tipo", () => {
    expect(isValidPersonalDocument("dni", "12345678Z")).toBe(true);
    expect(isValidPersonalDocument("nie", "12345678Z")).toBe(false);
    expect(isValidPersonalDocument("pasaporte", "XAB12345")).toBe(true);
  });
  it("normaliza espacios, puntos y guiones", () => {
    expect(normalizeIdNumber(" x-1234567.l ")).toBe("X1234567L");
  });
});
