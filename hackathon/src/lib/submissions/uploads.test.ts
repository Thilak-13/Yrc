import { describe, expect, it } from "vitest";
import { checkUpload, formatBytes, isKeyFor, uploadKey } from "./uploads";

describe("upload checks", () => {
  it("accepts the right file types, trusting the extension when browsers send odd MIME types", () => {
    expect(checkUpload("deck", { name: "Pitch.PDF", type: "application/pdf", size: 1000 })).toEqual({ ok: true, ext: "pdf", contentType: "application/pdf" });
    expect(checkUpload("code", { name: "src.zip", type: "application/x-zip-compressed", size: 10 })).toMatchObject({ ok: true, contentType: "application/zip" });
    expect(checkUpload("video", { name: "demo.mov", type: "", size: 10 })).toMatchObject({ ok: true, contentType: "video/quicktime" });
  });

  it("rejects wrong types, disguised files, empty files and oversize files", () => {
    expect(checkUpload("deck", { name: "deck.pptx", type: "application/vnd.ms-powerpoint", size: 10 })).toEqual({ ok: false, error: "Pitch deck must be PDF." });
    expect(checkUpload("deck", { name: "deck.pdf", type: "text/html", size: 10 })).toMatchObject({ ok: false });
    expect(checkUpload("code", { name: "src.zip", type: "application/zip", size: 0 })).toEqual({ ok: false, error: "That file is empty." });
    expect(checkUpload("deck", { name: "deck.pdf", type: "application/pdf", size: 26 * 1024 * 1024 })).toEqual({
      ok: false,
      error: "Pitch deck is too large (26 MB; the limit is 25 MB).",
    });
  });

  it("scopes object keys to the round, team and kind", () => {
    const key = uploadKey("r1", "t1", "deck", "pdf", "Ab3_x9-ZQ2");
    expect(key).toBe("rounds/r1/teams/t1/deck-Ab3_x9-ZQ2.pdf");
    expect(isKeyFor(key, "r1", "t1", "deck")).toBe(true);
    expect(isKeyFor(key, "r1", "t2", "deck")).toBe(false);
    expect(isKeyFor(key, "r1", "t1", "video")).toBe(false);
    expect(isKeyFor("rounds/r1/teams/t1/deck-../../etc.pdf", "r1", "t1", "deck")).toBe(false);
  });

  it("formats sizes for people", () => {
    expect([formatBytes(512), formatBytes(2048), formatBytes(1.5 * 1024 * 1024), formatBytes(300 * 1024 * 1024)]).toEqual(["512 B", "2 KB", "1.5 MB", "300 MB"]);
  });
});
