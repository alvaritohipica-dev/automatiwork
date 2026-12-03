import { describe, expect, it } from "vitest";
import { employeeFormSchema, labelOf, CONTRACT_TYPES, toEmployeeRow, toFormValues } from "./schema";
import { fieldErrors } from "@/lib/validation/auth";

const valid = {
  firstName: " José ",
  lastName: "García",
  documentType: "dni",
  documentNumber: "12.345.678-z",
  socialSecurityNumber: "28 1234567890",
  email: " JOSE@Ejemplo.es ",
  phone: "600 11 22 33",
  birthDate: "1990-05-01",
  jobTitle: "",
  department: "Taller",
  contractType: "indefinido",
  workday: "completa",
  hireDate: "2024-01-15",
  endDate: "",
  status: "activo",
  notes: "",
};

describe("formulario de empleado", () => {
  it("normaliza y convierte vacíos en nulos", () => {
    const r = employeeFormSchema.parse(valid);
    expect(toEmployeeRow(r)).toMatchObject({
      first_name: "José",
      document_number: "12345678Z",
      social_security_number: "281234567890",
      email: "jose@ejemplo.es",
      phone: "600112233",
      job_title: null,
      end_date: null,
      notes: null,
    });
  });

  it("rechaza DNI con letra incorrecta", () => {
    const r = employeeFormSchema.safeParse({ ...valid, documentNumber: "12345678A" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).documentNumber).toMatch(/DNI no es válido/);
  });

  it("rechaza fechas imposibles", () => {
    expect(employeeFormSchema.safeParse({ ...valid, hireDate: "2024-02-30" }).success).toBe(false);
  });

  it("la fecha de fin no puede ser anterior al alta", () => {
    const r = employeeFormSchema.safeParse({ ...valid, endDate: "2023-01-01" });
    expect(r.success).toBe(false);
  });

  it("un contrato finalizado necesita fecha de fin", () => {
    const r = employeeFormSchema.safeParse({ ...valid, status: "finalizado" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).endDate).toBeDefined();
  });

  it("rechaza valores fuera de las listas", () => {
    expect(employeeFormSchema.safeParse({ ...valid, contractType: "inventado" }).success).toBe(false);
  });

  it("ida y vuelta entre formulario y fila", () => {
    const row = toEmployeeRow(employeeFormSchema.parse(valid));
    const again = employeeFormSchema.parse(toFormValues(row));
    expect(toEmployeeRow(again)).toEqual(row);
  });

  it("etiquetas", () => {
    expect(labelOf(CONTRACT_TYPES, "fijo_discontinuo")).toBe("Fijo discontinuo");
    expect(labelOf(CONTRACT_TYPES, null)).toBe("—");
  });
});
