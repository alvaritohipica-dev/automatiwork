import { describe, expect, it } from "vitest";
import { daysUntil, formatDate, formatDateTime } from "./format";

describe("formatos", () => {
  it("fecha corta", () => {
    expect(formatDate("2024-01-05")).toBe("05/01/2024");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("basura")).toBe("—");
  });
  it("fecha y hora en Madrid (verano e invierno)", () => {
    expect(formatDateTime("2024-07-01T10:00:00Z")).toBe("01/07/2024, 12:00");
    expect(formatDateTime("2024-01-01T10:00:00Z")).toBe("01/01/2024, 11:00");
  });
  it("días hasta una fecha, según el día de Madrid", () => {
    // 23:30 UTC del 31/12 ya es 1 de enero en Madrid.
    const now = new Date("2024-12-31T23:30:00Z");
    expect(daysUntil("2025-01-01", now)).toBe(0);
    expect(daysUntil("2025-01-31", now)).toBe(30);
  });
});
