/**
 * Documentos y fotos de empleados.
 *
 * Documentos — orden seguro:
 *   1. Se valida el archivo (tamaño, extensión y firma real).
 *   2. Se crea la ficha 'pendiente' (la base comprueba empresa, empleado y permisos).
 *   3. Se sube el archivo al almacén privado.
 *   4. La ficha pasa a 'disponible'. Si la subida falla, se borra la ficha.
 *   Las fichas 'pendiente' de más de 1 hora (p. ej. el servidor se cayó a mitad)
 *   se limpian junto con su archivo.
 *
 * Fotos — se sube primero la nueva, luego se apunta a ella, y al final se
 * borra la anterior. Si apuntar falla, se borra la nueva.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { withUserContext } from "@/server/db";
import type { OrgSession } from "@/server/auth/session";
import { documentKey, photoKey, storage } from "@/server/storage";
import { can } from "@/lib/auth/permissions";
import { mapDbError } from "@/lib/db-errors";
import { isUuid } from "@/lib/ids";
import {
  checkFile,
  DOCUMENT_CATEGORIES,
  DOCUMENT_KINDS,
  MAX_FILE_BYTES,
  MAX_PHOTO_BYTES,
  PHOTO_KINDS,
  safeDisplayName,
  type DocumentCategory,
} from "@/lib/files/rules";

export type FileResult = { ok: true } | { ok: false; error: string; field?: string };

const STORAGE_DOWN = "No se ha podido guardar el archivo. Inténtalo de nuevo en unos minutos.";

async function readFile(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export async function cleanupStalePendingDocuments(session: OrgSession): Promise<void> {
  const stale = await withUserContext(session.userId, (tx) =>
    tx<{ id: string; storage_path: string }[]>`
      select id, storage_path from public.employee_documents
       where status = 'pendiente' and created_at < now() - interval '1 hour'
       limit 20`,
  );
  for (const doc of stale) {
    try {
      await storage().remove(doc.storage_path);
      await withUserContext(session.userId, (tx) => tx`delete from public.employee_documents where id = ${doc.id} and status = 'pendiente'`);
    } catch {
      // Se reintentará en la próxima subida.
    }
  }
}

export async function uploadDocument(
  session: OrgSession,
  input: { employeeId: string; title: string; category: string; file: File | null },
): Promise<FileResult> {
  if (!can(session, "documents:write")) return { ok: false, error: "No tienes permiso para subir documentos." };
  if (!isUuid(input.employeeId)) return { ok: false, error: "Empleado no válido." };

  const title = input.title.trim();
  if (title.length < 1 || title.length > 150) return { ok: false, field: "title", error: "Escribe un título (máximo 150 caracteres)." };
  if (!DOCUMENT_CATEGORIES.some((c) => c.value === input.category)) {
    return { ok: false, field: "category", error: "Elige una categoría." };
  }
  if (!input.file || input.file.size === 0) return { ok: false, field: "file", error: "Elige un archivo." };
  if (input.file.size > MAX_FILE_BYTES) return { ok: false, field: "file", error: "El archivo supera el tamaño máximo (4 MB)." };

  const bytes = await readFile(input.file);
  const check = checkFile(input.file.name, bytes, DOCUMENT_KINDS, MAX_FILE_BYTES);
  if (!check.ok) return { ok: false, field: "file", error: check.error };

  await cleanupStalePendingDocuments(session).catch(() => {});

  const fileId = randomUUID();
  const key = documentKey(session.org.id, input.employeeId, fileId, check.kind);

  let docId: string;
  try {
    const [row] = await withUserContext(session.userId, (tx) =>
      tx<{ id: string }[]>`
        insert into public.employee_documents
          (employee_id, category, title, original_name, mime_type, size_bytes, storage_path)
        values (${input.employeeId}, ${input.category as DocumentCategory}, ${title},
                ${safeDisplayName(input.file!.name)}, ${check.mime}, ${bytes.length}, ${key})
        returning id`,
    );
    docId = row.id;
  } catch (error) {
    const mapped = mapDbError(error);
    return { ok: false, error: mapped.message, field: mapped.field };
  }

  try {
    await storage().put(key, bytes, check.mime);
  } catch {
    await withUserContext(session.userId, (tx) => tx`delete from public.employee_documents where id = ${docId}`).catch(() => {});
    return { ok: false, error: STORAGE_DOWN };
  }

  await withUserContext(session.userId, (tx) =>
    tx`update public.employee_documents set status = 'disponible' where id = ${docId}`,
  );
  return { ok: true };
}

export async function deleteDocument(session: OrgSession, input: { employeeId: string; documentId: string }): Promise<FileResult> {
  if (!can(session, "documents:write")) return { ok: false, error: "No tienes permiso para borrar documentos." };
  if (!isUuid(input.documentId) || !isUuid(input.employeeId)) return { ok: false, error: "Documento no válido." };

  const [row] = await withUserContext(session.userId, (tx) =>
    tx<{ storage_path: string }[]>`
      delete from public.employee_documents
       where id = ${input.documentId} and employee_id = ${input.employeeId}
       returning storage_path`,
  );
  if (!row) return { ok: false, error: "El documento no existe o ya se borró." };

  try {
    await storage().remove(row.storage_path);
  } catch {
    // La ficha ya no existe: el archivo queda inaccesible (nadie puede firmar
    // un enlace sin ficha). Se registra para limpiarlo a mano si hiciera falta.
    console.error("Archivo huérfano tras borrar documento", row.storage_path);
  }
  return { ok: true };
}

/** Busca un documento disponible bajo RLS y devuelve lo necesario para firmar la descarga. */
export async function documentForDownload(session: OrgSession, employeeId: string, documentId: string) {
  if (!can(session, "documents:read") || !isUuid(employeeId) || !isUuid(documentId)) return null;
  const [row] = await withUserContext(session.userId, (tx) =>
    tx<{ storage_path: string; original_name: string; mime_type: string }[]>`
      select storage_path, original_name, mime_type
        from public.employee_documents
       where id = ${documentId} and employee_id = ${employeeId} and status = 'disponible'`,
  );
  return row ?? null;
}

export async function uploadPhoto(session: OrgSession, input: { employeeId: string; file: File | null }): Promise<FileResult> {
  if (!can(session, "employees:write")) return { ok: false, error: "No tienes permiso para cambiar la foto." };
  if (!isUuid(input.employeeId)) return { ok: false, error: "Empleado no válido." };
  if (!input.file || input.file.size === 0) return { ok: false, field: "photo", error: "Elige una imagen." };
  if (input.file.size > MAX_PHOTO_BYTES) return { ok: false, field: "photo", error: "La foto supera el tamaño máximo (2 MB)." };

  const bytes = await readFile(input.file);
  const check = checkFile(input.file.name, bytes, PHOTO_KINDS, MAX_PHOTO_BYTES);
  if (!check.ok) return { ok: false, field: "photo", error: check.error };

  // Antes de subir nada: ¿existe el empleado y puedo verlo?
  const [current] = await withUserContext(session.userId, (tx) =>
    tx<{ photo_path: string | null }[]>`select photo_path from public.employees where id = ${input.employeeId}`,
  );
  if (!current) return { ok: false, error: "El empleado no existe." };

  const key = photoKey(session.org.id, input.employeeId, randomUUID(), check.kind);
  try {
    await storage().put(key, bytes, check.mime);
  } catch {
    return { ok: false, error: STORAGE_DOWN };
  }

  try {
    const updated = await withUserContext(session.userId, (tx) =>
      tx`update public.employees set photo_path = ${key} where id = ${input.employeeId}`,
    );
    if (updated.count !== 1) throw new Error("no_update");
  } catch (error) {
    await storage().remove(key).catch(() => {});
    return { ok: false, error: mapDbError(error).message };
  }

  if (current.photo_path) await storage().remove(current.photo_path).catch(() => {});
  return { ok: true };
}

export async function removePhoto(session: OrgSession, employeeId: string): Promise<FileResult> {
  if (!can(session, "employees:write")) return { ok: false, error: "No tienes permiso para cambiar la foto." };
  if (!isUuid(employeeId)) return { ok: false, error: "Empleado no válido." };
  const [row] = await withUserContext(session.userId, (tx) =>
    tx<{ old_path: string | null }[]>`
      update public.employees e set photo_path = null
        from (select photo_path as old_path from public.employees where id = ${employeeId}) old
       where e.id = ${employeeId}
       returning old.old_path`,
  );
  if (!row) return { ok: false, error: "El empleado no existe." };
  if (row.old_path) await storage().remove(row.old_path).catch(() => {});
  return { ok: true };
}

export async function photoForDisplay(session: OrgSession, employeeId: string) {
  if (!can(session, "employees:read") || !isUuid(employeeId)) return null;
  const [row] = await withUserContext(session.userId, (tx) =>
    tx<{ photo_path: string | null }[]>`select photo_path from public.employees where id = ${employeeId}`,
  );
  return row?.photo_path ?? null;
}
