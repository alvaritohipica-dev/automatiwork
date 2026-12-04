import "server-only";
import { serverEnv } from "@/server/env";
import { createStorage, type Storage } from "./s3";

const globalForStorage = globalThis as unknown as { __awStorage?: Storage };

export function storage(): Storage {
  if (globalForStorage.__awStorage) return globalForStorage.__awStorage;
  const env = serverEnv();
  globalForStorage.__awStorage = createStorage({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });
  return globalForStorage.__awStorage;
}

/** Ruta de un documento: {empresa}/{empleado}/{uuid}.{ext} */
export function documentKey(orgId: string, employeeId: string, fileId: string, ext: string): string {
  return `${orgId}/${employeeId}/${fileId}.${ext}`;
}

/** Ruta de la foto: {empresa}/{empleado}/foto-{uuid}.{ext} */
export function photoKey(orgId: string, employeeId: string, fileId: string, ext: string): string {
  return `${orgId}/${employeeId}/foto-${fileId}.${ext}`;
}
