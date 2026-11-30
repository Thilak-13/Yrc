/**
 * What teams can upload with a submission, and the checks applied before a presigned URL is
 * issued. Pure (no SDK), so the file picker and the server share the same limits.
 */

export type UploadKind = "deck" | "video" | "code";

type KindSpec = { label: string; accept: string; types: Record<string, string>; maxBytes: number; hint: string };

const MB = 1024 * 1024;

export const UPLOAD_KINDS: Record<UploadKind, KindSpec> = {
  deck: { label: "Pitch deck", accept: ".pdf,application/pdf", types: { pdf: "application/pdf" }, maxBytes: 25 * MB, hint: "PDF, up to 25 MB" },
  video: {
    label: "Demo video",
    accept: ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime",
    types: { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" },
    maxBytes: 300 * MB,
    hint: "MP4, WebM or MOV, up to 300 MB",
  },
  code: {
    label: "Code archive",
    accept: ".zip,application/zip",
    types: { zip: "application/zip" },
    maxBytes: 100 * MB,
    hint: "ZIP, up to 100 MB",
  },
};

export const isUploadKind = (v: unknown): v is UploadKind => v === "deck" || v === "video" || v === "code";

/** Browsers disagree on MIME types (or send none), so the extension decides and must match. */
export function checkUpload(
  kind: UploadKind,
  file: { name: string; type: string; size: number },
): { ok: true; ext: string; contentType: string } | { ok: false; error: string } {
  const spec = UPLOAD_KINDS[kind];
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const contentType = spec.types[ext];
  const looseTypes = ["", "application/octet-stream", "application/x-zip-compressed", "application/x-zip"];
  if (!contentType || (file.type && !looseTypes.includes(file.type) && !Object.values(spec.types).includes(file.type))) {
    return { ok: false, error: `${spec.label} must be ${spec.hint.split(",")[0]}.` };
  }
  if (!Number.isInteger(file.size) || file.size <= 0) return { ok: false, error: "That file is empty." };
  if (file.size > spec.maxBytes) return { ok: false, error: `${spec.label} is too large (${formatBytes(file.size)}; the limit is ${formatBytes(spec.maxBytes)}).` };
  return { ok: true, ext, contentType };
}

/** Object keys are scoped to the round and team, so a key can be checked before it is attached. */
export function uploadKey(roundId: string, teamId: string, kind: UploadKind, ext: string, random: string): string {
  return `rounds/${roundId}/teams/${teamId}/${kind}-${random}.${ext}`;
}

export function isKeyFor(key: string, roundId: string, teamId: string, kind: UploadKind): boolean {
  const prefix = `rounds/${roundId}/teams/${teamId}/${kind}-`;
  return key.startsWith(prefix) && /^[A-Za-z0-9_-]{8,64}\.[a-z0-9]{2,5}$/.test(key.slice(prefix.length));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / MB;
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}
