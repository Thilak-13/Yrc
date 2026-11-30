import { presignDownload, storageEnabled } from "@/lib/storage";
import type { UploadKind } from "./uploads";

const KINDS: UploadKind[] = ["deck", "video", "code"];

/** Short-lived viewing links for a submission's uploaded files (null where there's no file or no storage). */
export async function viewUrls(files: Record<UploadKind, string | null>, baseName: string): Promise<Record<UploadKind, string | null>> {
  const out: Record<UploadKind, string | null> = { deck: null, video: null, code: null };
  if (!storageEnabled()) return out;
  await Promise.all(
    KINDS.map(async (kind) => {
      const key = files[kind];
      if (!key) return;
      const ext = key.split(".").pop() ?? "bin";
      out[kind] = await presignDownload(key, `${baseName}-${kind}.${ext}`);
    }),
  );
  return out;
}
