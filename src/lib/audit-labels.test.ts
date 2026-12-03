import { describe, expect, it } from "vitest";
import { describeActivity } from "./audit-labels";

describe("textos de actividad", () => {
  it("describe cambios con nombres de campo en español", () => {
    expect(
      describeActivity({ entity: "empleado", action: "modificar", changed_fields: ["job_title", "phone"], employee_name: "Ana Ruiz" }),
    ).toBe("Cambio en empleado Ana Ruiz: puesto, teléfono");
  });
  it("altas y borrados", () => {
    expect(describeActivity({ entity: "documento", action: "crear", changed_fields: [], employee_name: null })).toBe("Alta de documento");
    expect(describeActivity({ entity: "empleado", action: "eliminar", changed_fields: [], employee_name: null })).toBe("Borrado de empleado");
  });
});
