/**
 * Reglas de archivos: tipos permitidos, tamaño y comprobación de la FIRMA REAL
 * (los primeros bytes), no solo de la extensión. Lógica pura.
 */

export const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB (límite de Vercel para envíos)
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type FileKind = "pdf" | "jpg" | "png" | "webp";

export const MIME_BY_KIND: Record<FileKind, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const EXTENSIONS: Record<string, FileKind> = {
  pdf: "pdf",
  jpg: "jpg",
  jpeg: "jpg",
  png: "png",
  webp: "webp",
};

export const DOCUMENT_KINDS: readonly FileKind[] = ["pdf", "jpg", "png", "webp"];
export const PHOTO_KINDS: readonly FileKind[] = ["jpg", "png", "webp"];

export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
export const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export const DOCUMENT_CATEGORIES = [
  { value: "contrato", label: "Contrato" },
  { value: "nomina", label: "Nómina" },
  { value: "identificacion", label: "Identificación" },
  { value: "formacion", label: "Formación" },
  { value: "medico", label: "Médico" },
  { value: "otro", label: "Otro" },
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number]["value"];

export function kindFromName(name: string): FileKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return EXTENSIONS[ext] ?? null;
}

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);

/** Tipo real según los primeros bytes del archivo. */
export function sniffKind(bytes: Uint8Array): FileKind | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

export type FileCheck = { ok: true; kind: FileKind; mime: string } | { ok: false; error: string };

export function checkFile(
  name: string,
  bytes: Uint8Array,
  allowed: readonly FileKind[],
  maxBytes: number,
): FileCheck {
  if (bytes.length === 0) return { ok: false, error: "El archivo está vacío." };
  if (bytes.length > maxBytes) {
    return { ok: false, error: `El archivo supera el tamaño máximo (${Math.round(maxBytes / 1024 / 1024)} MB).` };
  }
  const byName = kindFromName(name);
  const allowedText = allowed.map((k) => k.toUpperCase()).join(", ");
  if (!byName || !allowed.includes(byName)) return { ok: false, error: `Tipo de archivo no permitido. Usa: ${allowedText}.` };
  const real = sniffKind(bytes);
  if (real !== byName) {
    return { ok: false, error: "El contenido del archivo no coincide con su extensión. Puede estar dañado o no ser lo que parece." };
  }
  return { ok: true, kind: real, mime: MIME_BY_KIND[real] };
}

/** Nombre original seguro para mostrar y para la descarga. */
export function safeDisplayName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f"\\/<>:|?*]/g, "_")
    .trim();
  return (cleaned || "archivo").slice(-200);
}

/** Cabecera Content-Disposition que funciona con tildes en todos los navegadores. */
export function contentDisposition(name: string, inline = false): string {
  const safe = safeDisplayName(name);
  const ascii = safe.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/[%;,]/g, "_") || "archivo";
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
