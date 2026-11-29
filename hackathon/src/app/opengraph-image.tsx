import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The preview card WhatsApp, LinkedIn and others show when someone shares the site.
// Rendered once at build time with the self-hosted brand font (no network requests).
export const alt = "YRC Hackathon 2027 — a 24-hour hackathon by the Youth Red Cross, Easwari Engineering College";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Cached, so the font read happens at build time and the image is prerendered (not rendered per request). */
async function loadFonts() {
  "use cache";
  const [bold, medium] = await Promise.all([
    readFile(join(process.cwd(), "src/fonts/og/plus-jakarta-sans-latin-800-normal.woff")),
    readFile(join(process.cwd(), "src/fonts/og/plus-jakarta-sans-latin-500-normal.woff")),
  ]);
  return { bold: new Uint8Array(bold), medium: new Uint8Array(medium) };
}

export default async function Image() {
  const { bold, medium } = await loadFonts();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "white",
          fontFamily: "Jakarta",
          background: "radial-gradient(circle at 50% -20%, #8b0c1e 0%, #4a040d 45%, #1a0104 80%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ display: "flex", padding: "10px 22px", borderRadius: 999, border: "2px solid rgba(235,216,110,.45)", color: "#ebd86e", fontSize: 24, fontWeight: 800, letterSpacing: 6 }}>
            YRC EEC FLAGSHIP EVENT
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 112, fontWeight: 800, lineHeight: 1, letterSpacing: -3 }}>
            YRC Hackathon&nbsp;<span style={{ color: "#ebd86e" }}>2027</span>
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 36, fontWeight: 500, color: "rgba(255,255,255,.8)" }}>
            24 hours of building for health, humanity and community
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,.75)" }}>
          <div style={{ display: "flex" }}>29–30 January 2027 · EEC, Ramapuram, Chennai</div>
          <div style={{ display: "flex", padding: "14px 30px", borderRadius: 18, background: "#ebd86e", color: "#1a0104", fontWeight: 800, whiteSpace: "nowrap" }}>Register now</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Jakarta", data: bold.buffer as ArrayBuffer, weight: 800, style: "normal" },
        { name: "Jakarta", data: medium.buffer as ArrayBuffer, weight: 500, style: "normal" },
      ],
    },
  );
}
