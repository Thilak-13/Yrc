/** Event setup editing on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("event setup (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const setup = await import("./setup");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  let health: typeof schema.tracks.$inferSelect;

  // What an HTML form posts: everything is a string, unchecked boxes are missing.
  const form = (o: Record<string, string | undefined>) => o;

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    [health] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
  });
  afterAll(() => pool.end());

  describe("event settings", () => {
    const base = {
      name: "YRC Hackathon 2027",
      tagline: "",
      venue: "EEC, Ramapuram",
      registrationOpensAt: "2026-12-10T00:00",
      registrationClosesAt: "2027-01-22T18:00",
      startsAt: "2027-01-29T09:00",
      endsAt: "2027-01-30T09:00",
    };

    it("saves dates entered in IST", async () => {
      await setup.saveEventSettings(form(base));
      const [s] = await db.select().from(schema.eventSettings);
      expect(s.registrationClosesAt.toISOString()).toBe("2027-01-22T12:30:00.000Z");
      expect(s.tagline).toBeNull();
    });

    it("rejects impossible date orders and bad dates", async () => {
      await expect(setup.saveEventSettings(form({ ...base, registrationClosesAt: "2026-12-01T00:00" }))).rejects.toThrow(/close after it opens/);
      await expect(setup.saveEventSettings(form({ ...base, endsAt: "2027-01-29T08:00" }))).rejects.toThrow(/end after it starts/);
      await expect(setup.saveEventSettings(form({ ...base, registrationClosesAt: "2027-01-29T10:00" }))).rejects.toThrow(/before the event starts/);
      await expect(setup.saveEventSettings(form({ ...base, startsAt: "" }))).rejects.toThrow(/pick a date/);
    });
  });

  describe("tracks", () => {
    it("updates fees entered in rupees, stored in paise", async () => {
      await setup.saveTrack(
        form({ id: health.id, name: health.name, description: "x", pricingMode: "PER_TEAM", basePricePaise: "1234.56", gstPercent: "0", minTeamSize: "2", maxTeamSize: "5", isActive: "on" }),
      );
      const [t] = await db.select().from(schema.tracks).where(eq(schema.tracks.id, health.id));
      expect(t).toMatchObject({ basePricePaise: 123456, gstPercent: 0, maxTeamSize: 5, isActive: true });
    });

    it("creates a new track with a unique slug and the standard rounds", async () => {
      const make = () =>
        setup.saveTrack(form({ name: "Health & Humanitarian Tech", pricingMode: "PER_MEMBER", basePricePaise: "250", gstPercent: "18", minTeamSize: "1", maxTeamSize: "4" }));
      const id = await make();
      const [t] = await db.select().from(schema.tracks).where(eq(schema.tracks.id, id));
      expect(t.slug).toBe("health-humanitarian-tech");
      expect(t.isActive).toBe(false); // unchecked box
      expect((await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, id))).map((r) => r.orderIndex)).toEqual([1, 2, 3]);
      const second = await make();
      expect((await db.select().from(schema.tracks).where(eq(schema.tracks.id, second)))[0].slug).toBe("health-humanitarian-tech-2");
    });

    it("rejects inverted team sizes, GST over 28 % and negative fees", async () => {
      const t = { name: "X track", pricingMode: "PER_TEAM", basePricePaise: "100", gstPercent: "18", minTeamSize: "4", maxTeamSize: "2" };
      await expect(setup.saveTrack(form(t))).rejects.toThrow(/can't be more than the maximum/);
      await expect(setup.saveTrack(form({ ...t, minTeamSize: "1", gstPercent: "40" }))).rejects.toThrow(/at most 28/);
      await expect(setup.saveTrack(form({ ...t, minTeamSize: "1", basePricePaise: "-5" }))).rejects.toThrow(/negative/);
    });
  });

  describe("add-ons", () => {
    it("treats a blank stock as unlimited and a number as a limit", async () => {
      const [lunch] = await db.select().from(schema.addons).where(eq(schema.addons.slug, "lunch-day1"));
      const row = { id: lunch.id, name: "Lunch (29 Jan)", category: "FOOD", scope: "PER_MEMBER", pricePaise: "150", maxQuantity: "1", entitlementType: "LUNCH", isActive: "on" };
      await setup.saveAddon(form({ ...row, stockRemaining: "120" }));
      expect((await db.select().from(schema.addons).where(eq(schema.addons.id, lunch.id)))[0]).toMatchObject({ stockRemaining: 120, pricePaise: 15000 });
      await setup.saveAddon(form({ ...row, stockRemaining: "" }));
      expect((await db.select().from(schema.addons).where(eq(schema.addons.id, lunch.id)))[0].stockRemaining).toBeNull();
    });

    it("insists per-person add-ons are scannable, team ones aren't, and no two share a scan type", async () => {
      const a = { name: "Second lunch", category: "FOOD", scope: "PER_MEMBER", pricePaise: "100", maxQuantity: "1", stockRemaining: "", isActive: "on" };
      await expect(setup.saveAddon(form({ ...a, entitlementType: "" }))).rejects.toThrow(/Scanned as/);
      await expect(setup.saveAddon(form({ ...a, entitlementType: "LUNCH" }))).rejects.toThrow(/already scanned as that type/);
      await expect(setup.saveAddon(form({ ...a, scope: "PER_TEAM", entitlementType: "LUNCH" }))).rejects.toThrow(/handed to the team/);
      // An inactive add-on doesn't clash.
      await expect(setup.saveAddon(form({ ...a, entitlementType: "LUNCH", isActive: undefined }))).resolves.toMatch(/[0-9a-f-]{36}/);
    });
  });

  describe("problem statements", () => {
    let hht1: typeof schema.problemStatements.$inferSelect;
    beforeAll(async () => {
      [hht1] = await db.select().from(schema.problemStatements).where(eq(schema.problemStatements.code, "HHT-01"));
      await db.update(schema.problemStatements).set({ lockedCount: 4 }).where(eq(schema.problemStatements.id, hht1.id));
    });
    const row = () => ({ id: hht1.id, code: "hht-01", title: "Blood donors", trackId: health.id, domain: "Healthcare", maxTeams: "10", isActive: "on" });

    it("saves edits and upper-cases codes", async () => {
      await setup.saveProblem(form({ ...row(), sponsor: "Rotary" }));
      expect((await db.select().from(schema.problemStatements).where(eq(schema.problemStatements.id, hht1.id)))[0]).toMatchObject({ code: "HHT-01", sponsor: "Rotary", lockedCount: 4 });
    });

    it("won't drop the team limit below teams already locked in, or move a chosen problem to another track", async () => {
      await expect(setup.saveProblem(form({ ...row(), maxTeams: "3" }))).rejects.toThrow(/can't be below 4/);
      await expect(setup.saveProblem(form({ ...row(), maxTeams: "4" }))).resolves.toBe(hht1.id);
      await expect(setup.saveProblem(form({ ...row(), maxTeams: "" }))).resolves.toBe(hht1.id); // no limit
      const [other] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
      await expect(setup.saveProblem(form({ ...row(), trackId: other.id }))).rejects.toThrow(/can't move to another track/);
    });

    it("refuses a duplicate code", async () => {
      await expect(setup.saveProblem(form({ code: "HHT-01", title: "Copy", trackId: health.id, domain: "Health" }))).rejects.toThrow(/already uses the code/);
    });
  });

  describe("rounds", () => {
    it("saves dates and a valid rubric; rejects bad JSON and inverted windows", async () => {
      const [r1] = await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, health.id));
      const rubric = JSON.stringify([{ key: "impact", label: "Impact", maxScore: 10, weight: 100 }]);
      const base = { id: r1.id, name: "Round 1 — Idea", opensAt: "2026-12-10T00:00", closesAt: "2027-01-21T23:59", isBlindJudging: "on", rubricJson: rubric };
      await setup.saveRound(form(base));
      const [saved] = await db.select().from(schema.rounds).where(eq(schema.rounds.id, r1.id));
      expect(saved.rubricJson).toEqual([{ key: "impact", label: "Impact", maxScore: 10, weight: 100 }]);
      await expect(setup.saveRound(form({ ...base, rubricJson: "{not json" }))).rejects.toThrow(/valid JSON/);
      await expect(setup.saveRound(form({ ...base, rubricJson: "[]" }))).rejects.toThrow(/at least one/);
      await expect(setup.saveRound(form({ ...base, closesAt: "2026-12-01T00:00" }))).rejects.toThrow(/close after it opens/);
    });
  });
});
