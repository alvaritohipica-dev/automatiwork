import { describe, expect, it } from "vitest";
import { normalizePostgresUrl } from "./postgres-url";

describe("normalizePostgresUrl", () => {
  it("la cadena típica de Neon: quita channel_binding y exige certificado válido", () => {
    const out = new URL(
      normalizePostgresUrl(
        "postgresql://automatiwork_app:abc-def-ghi@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
      ),
    );
    expect(out.searchParams.get("channel_binding")).toBeNull();
    expect(out.searchParams.get("sslmode")).toBe("verify-full");
    expect(out.username).toBe("automatiwork_app");
    expect(out.password).toBe("abc-def-ghi");
    expect(out.hostname).toBe("ep-x-pooler.eu-central-1.aws.neon.tech");
    expect(out.pathname).toBe("/neondb");
  });

  it("no toca conexiones locales ni las que no piden SSL", () => {
    expect(normalizePostgresUrl("postgresql://u:p@localhost:5432/db?sslmode=require")).toContain("sslmode=require");
    expect(normalizePostgresUrl("postgresql://u:p@db.example.com/db")).toBe("postgresql://u:p@db.example.com/db");
  });

  it("respeta verify-full y disable", () => {
    expect(normalizePostgresUrl("postgresql://u:p@h.example.com/db?sslmode=verify-full")).toContain("sslmode=verify-full");
    expect(normalizePostgresUrl("postgresql://u:p@h.example.com/db?sslmode=disable")).toContain("sslmode=disable");
  });
});
