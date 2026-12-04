import { cacheLife, cacheTag } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { eventSettings, rounds, tracks } from "@/db/schema";
import { EVENT_SETTINGS, TRACKS } from "@/db/seed-data";
import { isLayoutPreview } from "./demo";

/** Admin edits call updateTag(PUBLIC_EVENT_TAG) so the public pages show them immediately. */
export const PUBLIC_EVENT_TAG = "public-event";

const life = { stale: 300, revalidate: 300, expire: 3600 };

/** Public, non-personal data for the landing page, cached on the server. */
export async function getPublicTracks() {
  "use cache";
  cacheLife(life);
  cacheTag(PUBLIC_EVENT_TAG);
  if (isLayoutPreview()) return TRACKS;
  return db
    .select({
      slug: tracks.slug,
      name: tracks.name,
      description: tracks.description,
      pricingMode: tracks.pricingMode,
      basePricePaise: tracks.basePricePaise,
      gstPercent: tracks.gstPercent,
      minTeamSize: tracks.minTeamSize,
      maxTeamSize: tracks.maxTeamSize,
    })
    .from(tracks)
    .where(eq(tracks.isActive, true))
    .orderBy(asc(tracks.name));
}

export async function getPublicEvent() {
  "use cache";
  cacheLife(life);
  cacheTag(PUBLIC_EVENT_TAG);
  if (isLayoutPreview()) return null;
  const [s] = await db.select().from(eventSettings).where(eq(eventSettings.id, 1));
  return s ?? null;
}

export type ScheduleItem = { at: Date; title: string; detail: string };

/**
 * The public schedule, built from the event dates and the rounds of the first active track,
 * so changing a date on /admin/setup changes it here too.
 */
export async function getPublicSchedule(): Promise<ScheduleItem[]> {
  "use cache";
  cacheLife(life);
  cacheTag(PUBLIC_EVENT_TAG);
  const layoutPreview = isLayoutPreview();
  const [s] = layoutPreview ? [EVENT_SETTINGS] : await db.select().from(eventSettings).where(eq(eventSettings.id, 1));
  if (!s) return [];
  const [track] = layoutPreview ? [] : await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.isActive, true)).orderBy(asc(tracks.createdAt)).limit(1);
  const trackRounds = track
    ? await db.select().from(rounds).where(and(eq(rounds.trackId, track.id))).orderBy(asc(rounds.orderIndex))
    : [];
  const [r1, ...onSite] = trackRounds;

  const items: ScheduleItem[] = [
    { at: s.registrationOpensAt, title: "Registration opens", detail: "Form your team and register online." },
    { at: s.registrationClosesAt, title: "Registration closes", detail: "Last day to register and pay for your team." },
    ...(r1 ? [{ at: r1.closesAt, title: `${r1.name} closes`, detail: "Choose a problem statement and submit your idea abstract by now." }] : []),
    { at: s.startsAt, title: "Opening & hacking begins", detail: "Check in at the gate with your QR pass. The clock starts." },
    ...onSite.map((r) => ({ at: r.opensAt, title: r.name, detail: r.isBlindJudging ? "Judges review your progress." : "Final submissions lock." })),
    { at: s.endsAt, title: "Finale & results", detail: "Live pitches from finalists, then the winners are announced." },
  ];
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}
