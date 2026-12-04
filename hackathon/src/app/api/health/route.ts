import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getValkey } from "@/lib/valkey";
import { withScannerTimeout } from "@/lib/scanner/connection";

/** Readiness is separate from a rendered landing page and exposes no service credentials. */
export async function GET() {
  await connection();
  try {
    await withScannerTimeout(db.execute(sql`select id from event_settings where id = 1`).then((result) => {
      if (!result.rows.length) throw new Error("Event not seeded");
    }), 5_000);
    const valkey = getValkey();
    if (valkey) await withScannerTimeout(valkey.ping(), 5_000);
    else if (process.env.NODE_ENV === "production") throw new Error("Queue service missing");
    return Response.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
