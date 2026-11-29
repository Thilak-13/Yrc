import { eq } from "drizzle-orm";
import { db } from "@/db";
import { eventSettings } from "@/db/schema";

export type EventSettings = typeof eventSettings.$inferSelect;

export async function getEventSettings(): Promise<EventSettings> {
  const [row] = await db.select().from(eventSettings).where(eq(eventSettings.id, 1));
  if (!row) throw new Error("event_settings is empty — run `pnpm db:seed`.");
  return row;
}

export type RegistrationState = "NOT_YET_OPEN" | "OPEN" | "CLOSED";

export function registrationState(
  s: Pick<EventSettings, "registrationOpensAt" | "registrationClosesAt">,
  now = new Date(),
  allowEarly = process.env.ALLOW_EARLY_REGISTRATION === "true",
): RegistrationState {
  if (now > s.registrationClosesAt) return "CLOSED";
  if (now < s.registrationOpensAt && !allowEarly) return "NOT_YET_OPEN";
  return "OPEN";
}
