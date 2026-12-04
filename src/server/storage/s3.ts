/**
 * Almacén de archivos S3-compatible (Cloudflare R2 en producción).
 * El bucket es PRIVADO: nadie accede sin un enlace firmado de corta duración,
 * y esos enlaces solo se generan tras comprobar permisos en la base de datos.
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** true: https://host/bucket/clave. false: https://bucket.host/clave (Railway). */
  forcePathStyle: boolean;
};

export const SIGNED_URL_SECONDS = 60;

export function createStorage(config: StorageConfig) {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  const Bucket = config.bucket;

  return {
    async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
      await client.send(
        new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "private, no-store" }),
      );
    },

    async remove(key: string): Promise<void> {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },

    async exists(key: string): Promise<boolean> {
      try {
        await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return true;
      } catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404) return false;
        throw error;
      }
    },

    async getBytes(key: string): Promise<Uint8Array> {
      const out = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!out.Body) throw new Error("Objeto vacío");
      return out.Body.transformToByteArray();
    },

    /** Enlace de descarga firmado, válido SIGNED_URL_SECONDS segundos. */
    async signedDownloadUrl(key: string, contentDisposition: string, contentType: string): Promise<string> {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ResponseContentDisposition: contentDisposition,
          ResponseContentType: contentType,
          ResponseCacheControl: "private, no-store",
        }),
        { expiresIn: SIGNED_URL_SECONDS },
      );
    },
  };
}

export type Storage = ReturnType<typeof createStorage>;
