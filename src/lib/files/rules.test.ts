import { describe, expect, it } from "vitest";
import { checkFile, contentDisposition, DOCUMENT_KINDS, formatBytes, PHOTO_KINDS, safeDisplayName, sniffKind } from "./rules";

const pdf = new TextEncoder().encode("%PDF-1.7\n...");
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);

describe("firma real de archivos", () => {
  it("reconoce PDF, PNG, JPG y WEBP", () => {
    expect(sniffKind(pdf)).toBe("pdf");
    expect(sniffKind(png)).toBe("png");
    expect(sniffKind(jpg)).toBe("jpg");
    expect(sniffKind(webp)).toBe("webp");
    expect(sniffKind(exe)).toBeNull();
  });

  it("acepta un archivo cuya extensión coincide con su contenido", () => {
    expect(checkFile("contrato.PDF", pdf, DOCUMENT_KINDS, 1000)).toEqual({ ok: true, kind: "pdf", mime: "application/pdf" });
    expect(checkFile("foto.jpeg", jpg, PHOTO_KINDS, 1000)).toMatchObject({ ok: true, kind: "jpg" });
  });

  it("rechaza un programa disfrazado de PDF", () => {
    expect(checkFile("factura.pdf", exe, DOCUMENT_KINDS, 1000)).toMatchObject({ ok: false });
  });

  it("rechaza un PDF como foto", () => {
    expect(checkFile("foto.pdf", pdf, PHOTO_KINDS, 1000)).toMatchObject({ ok: false });
  });

  it("rechaza vacíos y demasiado grandes", () => {
    expect(checkFile("a.pdf", new Uint8Array(), DOCUMENT_KINDS, 1000)).toMatchObject({ ok: false, error: "El archivo está vacío." });
    expect(checkFile("a.pdf", pdf, DOCUMENT_KINDS, 5)).toMatchObject({ ok: false });
  });

  it("rechaza extensiones no permitidas", () => {
    expect(checkFile("a.docx", pdf, DOCUMENT_KINDS, 1000)).toMatchObject({ ok: false });
    expect(checkFile("sin-extension", pdf, DOCUMENT_KINDS, 1000)).toMatchObject({ ok: false });
  });
});

describe("nombres de archivo", () => {
  it("limpia caracteres peligrosos", () => {
    expect(safeDisplayName('../../etc/"passwd"\n.pdf')).toBe(".._.._etc__passwd__.pdf");
  });
  it("genera Content-Disposition con tildes", () => {
    const h = contentDisposition("Nómina enero.pdf");
    expect(h).toContain('filename="Nomina enero.pdf"');
    expect(h).toContain("filename*=UTF-8''N%C3%B3mina%20enero.pdf");
  });
  it("formatea tamaños", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });
});
