import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { addons, eventSettings, problemStatements, rounds, tracks, type RubricCriterion } from "@/db/schema";
import { ROUNDS } from "@/db/seed-data";
import { violatedConstraint } from "@/lib/db-errors";
import { fromISTInput } from "@/lib/event-format";

/**
 * Event setup that admins edit from /admin/setup. Every write is validated here (not in the
 * form), and the rules other features depend on are enforced: problem caps can't drop below
 * teams already locked in, per-person add-ons must say how they're scanned, and so on.
 * Money is entered in rupees and stored in paise.
 */

export class SetupError extends Error {}

const ENTITLEMENT_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "MIDNIGHT_SNACK", "BOARDING", "MERCH"] as const;

// FormData gives strings (or null for missing fields); these helpers accept either.
const text = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v ?? "").toString().trim(), z.string().min(min, `${label} is too short`).max(max, `${label} is too long`));
const optionalText = (max: number) =>
  z.preprocess((v) => (v ?? "").toString().trim(), z.string().max(max)).transform((v) => (v === "" ? null : v));
const istDate = (label: string) =>
  z.preprocess((v) => (v ?? "").toString(), z.string()).transform((v, ctx) => {
    const d = fromISTInput(v);
    if (!d) ctx.addIssue({ code: "custom", message: `${label}: pick a date and time` });
    return d ?? new Date(0);
  });
const int = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ message: `${label} is required` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`));
const optionalInt = (min: number, label: string) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).nullable());
const rupees = (label: string) =>
  z
    .preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ message: `${label} is required` }).min(0, `${label} can't be negative`).max(1_000_000, `${label} is too large`))
    .transform((r) => Math.round(r * 100));
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const optionalId = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().uuid().optional());

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new SetupError(r.error.issues[0]?.message ?? "Please check the form.");
  return r.data;
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "item"
  );
}

async function uniqueSlug(table: typeof tracks | typeof addons, name: string) {
  const base = slugify(name);
  const taken = new Set((await db.select({ slug: table.slug }).from(table)).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/* ───────────── Event settings ───────────── */

const eventSchema = z
  .object({
    name: text(3, 80, "Event name"),
    tagline: optionalText(200),
    venue: text(3, 160, "Venue"),
    registrationOpensAt: istDate("Registration opens"),
    registrationClosesAt: istDate("Registration closes"),
    startsAt: istDate("Event starts"),
    endsAt: istDate("Event ends"),
  })
  .superRefine((v, ctx) => {
    if (v.registrationClosesAt <= v.registrationOpensAt) ctx.addIssue({ code: "custom", message: "Registration must close after it opens." });
    if (v.endsAt <= v.startsAt) ctx.addIssue({ code: "custom", message: "The event must end after it starts." });
    if (v.registrationClosesAt > v.startsAt) ctx.addIssue({ code: "custom", message: "Registration should close before the event starts." });
  });

export async function saveEventSettings(input: unknown) {
  const v = parse(eventSchema, input);
  await db.update(eventSettings).set(v).where(eq(eventSettings.id, 1));
}

/* ───────────── Tracks ───────────── */

const trackSchema = z
  .object({
    id: optionalId,
    name: text(2, 60, "Track name"),
    description: optionalText(500),
    pricingMode: z.enum(["PER_TEAM", "PER_MEMBER"], { message: "Choose how the fee is charged" }),
    basePricePaise: rupees("Fee"),
    gstPercent: int(0, 28, "GST %"),
    minTeamSize: int(1, 10, "Minimum team size"),
    maxTeamSize: int(1, 10, "Maximum team size"),
    isActive: checkbox,
  })
  .refine((v) => v.minTeamSize <= v.maxTeamSize, { message: "Minimum team size can't be more than the maximum." });

/** Creates or updates a track. A new track gets the standard three rounds (deadlines come from Round 1). */
export async function saveTrack(input: unknown): Promise<string> {
  const { id, description, ...v } = parse(trackSchema, input);
  const values = { ...v, description: description ?? "" };
  if (id) {
    const updated = await db.update(tracks).set(values).where(eq(tracks.id, id)).returning({ id: tracks.id });
    if (!updated.length) throw new SetupError("That track no longer exists.");
    return id;
  }
  const slug = await uniqueSlug(tracks, v.name);
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(tracks).values({ ...values, slug }).returning({ id: tracks.id });
    await tx.insert(rounds).values(ROUNDS.map((r) => ({ ...r, trackId: row.id })));
    return row.id;
  });
}

/* ───────────── Add-ons ───────────── */

const addonSchema = z
  .object({
    id: optionalId,
    name: text(2, 80, "Add-on name"),
    description: optionalText(300),
    category: z.enum(["FOOD", "BOARDING", "MERCH", "HARDWARE"], { message: "Choose a category" }),
    scope: z.enum(["PER_MEMBER", "PER_TEAM"], { message: "Choose who it's for" }),
    pricePaise: rupees("Price"),
    maxQuantity: int(1, 50, "Max quantity"),
    stockRemaining: optionalInt(0, "Stock"),
    entitlementType: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(ENTITLEMENT_TYPES).nullable()),
    isActive: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.scope === "PER_MEMBER" && !v.entitlementType) {
      ctx.addIssue({ code: "custom", message: "Per-person add-ons need a 'Scanned as' type so volunteers can hand them out." });
    }
    if (v.scope === "PER_TEAM" && v.entitlementType) {
      ctx.addIssue({ code: "custom", message: "Team add-ons are handed to the team, not scanned per person. Set 'Scanned as' to none." });
    }
  });

export async function saveAddon(input: unknown): Promise<string> {
  const { id, description, ...v } = parse(addonSchema, input);
  const values = { ...v, description: description ?? "" };
  if (v.entitlementType && v.isActive) {
    // Each person can hold one pass of each type, so two add-ons can't share a type.
    const [clash] = await db
      .select({ name: addons.name })
      .from(addons)
      .where(and(eq(addons.entitlementType, v.entitlementType), eq(addons.isActive, true), id ? ne(addons.id, id) : sql`true`));
    if (clash) throw new SetupError(`"${clash.name}" is already scanned as that type. Pick a different type or turn that add-on off first.`);
  }
  if (id) {
    const updated = await db.update(addons).set(values).where(eq(addons.id, id)).returning({ id: addons.id });
    if (!updated.length) throw new SetupError("That add-on no longer exists.");
    return id;
  }
  const [row] = await db
    .insert(addons)
    .values({ ...values, slug: await uniqueSlug(addons, v.name), trackId: null })
    .returning({ id: addons.id });
  return row.id;
}

/* ───────────── Problem statements ───────────── */

const problemSchema = z.object({
  id: optionalId,
  code: z.preprocess(
    (v) => (v ?? "").toString().trim().toUpperCase(),
    z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,11}$/, "Code: 2–12 letters, numbers or dashes, e.g. HHT-04"),
  ),
  title: text(3, 120, "Title"),
  trackId: z.string({ message: "Choose a track" }).uuid("Choose a track"),
  domain: text(2, 40, "Domain"),
  difficulty: optionalText(20),
  sponsor: optionalText(60),
  descriptionMarkdown: optionalText(4000),
  maxTeams: optionalInt(1, "Team limit"),
  isActive: checkbox,
});

export async function saveProblem(input: unknown): Promise<string> {
  const { id, descriptionMarkdown, ...v } = parse(problemSchema, input);
  const values = { ...v, descriptionMarkdown: descriptionMarkdown ?? "" };
  try {
    return await db.transaction(async (tx) => {
      const [track] = await tx.select({ id: tracks.id }).from(tracks).where(eq(tracks.id, v.trackId));
      if (!track) throw new SetupError("Choose a track.");
      if (!id) {
        const [row] = await tx.insert(problemStatements).values(values).returning({ id: problemStatements.id });
        return row.id;
      }
      // Lock the row so a team locking in at the same moment can't slip past the checks below.
      const [current] = await tx.select().from(problemStatements).where(eq(problemStatements.id, id)).for("update");
      if (!current) throw new SetupError("That problem statement no longer exists.");
      if (current.lockedCount > 0 && current.trackId !== v.trackId) {
        throw new SetupError(`${current.lockedCount} team(s) have chosen this problem, so it can't move to another track.`);
      }
      if (v.maxTeams !== null && v.maxTeams < current.lockedCount) {
        throw new SetupError(`${current.lockedCount} team(s) have already chosen this problem, so the limit can't be below ${current.lockedCount}.`);
      }
      await tx.update(problemStatements).set(values).where(eq(problemStatements.id, id));
      return id;
    });
  } catch (e) {
    if (violatedConstraint(e)?.includes("code")) throw new SetupError(`Another problem statement already uses the code ${v.code}.`);
    throw e;
  }
}

/* ───────────── Rounds ───────────── */

const rubricSchema = z
  .array(
    z.object({
      key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/, "Rubric keys: lowercase letters, numbers, underscores"),
      label: z.string().trim().min(2).max(60),
      maxScore: z.number().int().min(1).max(100),
      weight: z.number().min(1).max(100),
    }),
  )
  .min(1, "The rubric needs at least one criterion")
  .refine((r) => new Set(r.map((c) => c.key)).size === r.length, "Each rubric key must be different");

const roundSchema = z
  .object({
    id: z.string().uuid(),
    name: text(2, 80, "Round name"),
    opensAt: istDate("Opens"),
    closesAt: istDate("Closes"),
    isBlindJudging: checkbox,
    rubricJson: z.preprocess((v) => (v ?? "").toString(), z.string()).transform((raw, ctx): RubricCriterion[] => {
      try {
        const parsed = rubricSchema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
        ctx.addIssue({ code: "custom", message: parsed.error.issues[0]?.message ?? "Rubric is invalid" });
      } catch {
        ctx.addIssue({ code: "custom", message: "Rubric isn't valid JSON" });
      }
      return [];
    }),
  })
  .refine((v) => v.closesAt > v.opensAt, { message: "A round must close after it opens." });

export async function saveRound(input: unknown) {
  const { id, ...v } = parse(roundSchema, input);
  const updated = await db.update(rounds).set(v).where(eq(rounds.id, id)).returning({ id: rounds.id });
  if (!updated.length) throw new SetupError("That round no longer exists.");
}

/* ───────────── Read ───────────── */

export async function getSetupData() {
  const [settings] = await db.select().from(eventSettings).where(eq(eventSettings.id, 1));
  const [allTracks, allAddons, problems, allRounds] = await Promise.all([
    db.select().from(tracks).orderBy(asc(tracks.createdAt)),
    db.select().from(addons).orderBy(asc(addons.category), asc(addons.createdAt)),
    db.select().from(problemStatements).orderBy(asc(problemStatements.code)),
    db.select().from(rounds).orderBy(asc(rounds.orderIndex)),
  ]);
  return { settings, tracks: allTracks, addons: allAddons, problems, rounds: allRounds };
}
