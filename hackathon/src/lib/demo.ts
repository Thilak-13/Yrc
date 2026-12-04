/** A hosted beta without a database can show sample event details. */
export function isLayoutPreview(): boolean {
  return process.env.NEXT_PUBLIC_BETA_MODE === "true" && !process.env.DATABASE_URL;
}

/** Simulator access is confined to an explicit local development demo. */
export function isLocalDemo(env: Record<string, string | undefined> = process.env): boolean {
  if (env.LOCAL_DEMO_MODE !== "true" || env.NODE_ENV !== "development") return false;
  try {
    const app = new URL(env.NEXT_PUBLIC_APP_URL ?? "");
    const db = new URL(env.DATABASE_URL ?? "");
    return ["localhost", "127.0.0.1"].includes(app.hostname) && ["localhost", "127.0.0.1"].includes(db.hostname) && db.pathname === "/hackathon_demo";
  } catch { return false; }
}
