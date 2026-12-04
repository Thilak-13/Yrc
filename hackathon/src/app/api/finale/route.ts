import { readFinale } from "@/lib/finale/store";

export async function GET() {
  try {
    return Response.json({ state: await readFinale(), serverTime: Date.now() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Live updates are unavailable. Reconnecting…" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
