/**
 * S3-compatible object storage (RustFS in production). Browsers upload and view files through
 * short-lived presigned URLs, so large files never pass through the Node.js server.
 * Without S3_* settings, storage is simply off: teams can still submit links.
 */
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type Config = { endpoint: string; publicEndpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string };

export function storageConfig(env: NodeJS.ProcessEnv = process.env): Config | null {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return {
    endpoint: S3_ENDPOINT,
    // Browsers must reach the host the URL is signed for; the server may use an internal address.
    publicEndpoint: env.S3_PUBLIC_ENDPOINT || S3_ENDPOINT,
    region: env.S3_REGION || "us-east-1",
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  };
}

export const storageEnabled = () => storageConfig() !== null;

const cache = globalThis as unknown as { s3?: { key: string; internal: S3Client; public: S3Client; bucket: string } };

function clients() {
  const cfg = storageConfig();
  if (!cfg) throw new Error("Storage is not configured (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).");
  const key = JSON.stringify(cfg);
  if (cache.s3?.key !== key) {
    const make = (endpoint: string) =>
      new S3Client({
        endpoint,
        region: cfg.region,
        forcePathStyle: true, // RustFS and other self-hosted S3 servers use path-style URLs
        credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
        // Newer SDKs add checksum parameters to presigned URLs, which a browser PUT can't satisfy.
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      });
    cache.s3 = { key, internal: make(cfg.endpoint), public: make(cfg.publicEndpoint), bucket: cfg.bucket };
  }
  return cache.s3;
}

/** A 10-minute upload URL bound to this exact key, type and size (the server rejects anything else). */
export async function presignUpload(key: string, contentType: string, contentLength: number) {
  const s3 = clients();
  const url = await getSignedUrl(s3.public, new PutObjectCommand({ Bucket: s3.bucket, Key: key, ContentType: contentType, ContentLength: contentLength }), {
    expiresIn: 600,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
  return { url, headers: { "Content-Type": contentType } };
}

/** A 15-minute viewing link that opens in the browser (PDFs and videos play inline). */
export async function presignDownload(key: string, filename: string) {
  const s3 = clients();
  return getSignedUrl(
    s3.public,
    new GetObjectCommand({ Bucket: s3.bucket, Key: key, ResponseContentDisposition: `inline; filename="${filename.replace(/[^\w.-]/g, "_")}"` }),
    { expiresIn: 900 },
  );
}

/** Size and type of an uploaded object, or null when it isn't there. */
export async function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  const s3 = clients();
  try {
    const r = await s3.internal.send(new HeadObjectCommand({ Bucket: s3.bucket, Key: key }));
    return { size: r.ContentLength ?? 0, contentType: r.ContentType ?? "" };
  } catch (e) {
    const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || status === 403) return null;
    throw e;
  }
}

/** Best effort: a replaced upload shouldn't linger, but a failed delete mustn't fail the save. */
export async function deleteObject(key: string): Promise<void> {
  try {
    const s3 = clients();
    await s3.internal.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
  } catch (e) {
    console.error("[storage] couldn't delete", key, (e as Error).message);
  }
}

/** Retention jobs must retry failed removals rather than declare data deleted. */
export async function deleteObjectStrict(key: string): Promise<void> {
  const s3 = clients();
  await s3.internal.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
}
