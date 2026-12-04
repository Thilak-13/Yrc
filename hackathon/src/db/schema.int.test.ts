/**
 * Integration tests against a real, disposable PostgreSQL database.
 * Run with: TEST_DATABASE_URL=postgresql://…/hackathon_test pnpm test
 * Skipped when TEST_DATABASE_URL is unset.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "./schema";
import { seed } from "./seed";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database schema (integration)", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });

  /** Resolves to the Postgres constraint name a failing statement violated. */
  async function violated(p: Promise<unknown>): Promise<string> {
    try {
      await p;
    } catch (e) {
      const err = e as { cause?: { constraint?: string }; constraint?: string };
      return err.cause?.constraint ?? err.constraint ?? "unknown";
    }
    throw new Error("expected a constraint violation, but the statement succeeded");
  }

  let trackId: string;
  let leaderId: string;
  let teamId: string;

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
    trackId = track.id;
    leaderId = "user_leader";
    await db.insert(schema.user).values({ id: leaderId, name: "Lead", email: "lead@test.in" });
    const [team] = await db
      .insert(schema.teams)
      .values({ teamCode: "YRC27-001", name: "Alpha", trackId, leaderId, inviteCode: "INV001" })
      .returning();
    teamId = team.id;
  });

  afterAll(() => pool.end());

  it("seeding twice changes nothing", async () => {
    const before = await seed(db);
    const after = await seed(db);
    expect(after).toEqual(before);
    expect(after).toEqual({ tracks: 2, addons: 7, problems: 6, rounds: 6 });
  });

  it("refuses to lock a problem statement past its cap", async () => {
    await db.update(schema.problemStatements).set({ lockedCount: 10 }).where(eq(schema.problemStatements.code, "HHT-01"));
    expect(
      await violated(
        db.update(schema.problemStatements).set({ lockedCount: 11 }).where(eq(schema.problemStatements.code, "HHT-01")),
      ),
    ).toBe("problem_statements_cap");
  });

  it("reseeding preserves organiser edits and live counters", async () => {
    // Roll the fixture changes back so the remaining constraint tests retain their defaults.
    const rollback = new Error("rollback seed fixture");
    await expect(db.transaction(async (tx) => {
      await tx.update(schema.eventSettings).set({ venue: "Beta venue" });
      await tx.update(schema.tracks).set({ name: "Edited track", basePricePaise: 12345 });
      await tx.update(schema.addons).set({ name: "Edited addon", stockRemaining: 3 });
      await tx.update(schema.problemStatements).set({ title: "Edited brief", lockedCount: 1 });
      await tx.update(schema.rounds).set({ name: "Edited round" });
      await seed(tx as unknown as Parameters<typeof seed>[0]);
      expect((await tx.select().from(schema.eventSettings))[0].venue).toBe("Beta venue");
      expect((await tx.select().from(schema.tracks)).every((r) => r.name === "Edited track" && r.basePricePaise === 12345)).toBe(true);
      expect((await tx.select().from(schema.addons)).every((r) => r.name === "Edited addon" && r.stockRemaining === 3)).toBe(true);
      expect((await tx.select().from(schema.problemStatements)).every((r) => r.title === "Edited brief" && r.lockedCount === 1)).toBe(true);
      expect((await tx.select().from(schema.rounds)).every((r) => r.name === "Edited round")).toBe(true);
      throw rollback;
    })).rejects.toBe(rollback);
  });

  it("allows unlimited locks when the cap is null", async () => {
    await db.update(schema.problemStatements).set({ lockedCount: 500 }).where(eq(schema.problemStatements.code, "OI-03"));
  });

  it("refuses an order whose total is not subtotal + GST", async () => {
    expect(
      await violated(
        db.insert(schema.orders).values({ teamId, payerUserId: leaderId, subtotalPaise: 100_000, gstPaise: 18_000, totalPaise: 100_000 }),
      ),
    ).toBe("orders_total_matches");
  });

  it("refuses to mark an order PAID without a payment id", async () => {
    expect(
      await violated(
        db.insert(schema.orders).values({ teamId, payerUserId: leaderId, subtotalPaise: 100, gstPaise: 18, totalPaise: 118, status: "PAID" }),
      ),
    ).toBe("orders_paid_has_payment");
  });

  it("refuses an order line whose total is not quantity × unit price", async () => {
    const [order] = await db
      .insert(schema.orders)
      .values({ teamId, payerUserId: leaderId, subtotalPaise: 100_000, gstPaise: 18_000, totalPaise: 118_000 })
      .returning();
    expect(
      await violated(
        db.insert(schema.orderItems).values({
          orderId: order.id, itemType: "BASE_REGISTRATION", description: "Registration", quantity: 2, unitPricePaise: 500, lineTotalPaise: 999,
        }),
      ),
    ).toBe("order_items_line_total");
  });

  it("allows one evaluation per judge per team per round", async () => {
    const [round] = await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, trackId)).limit(1);
    await db.insert(schema.user).values({ id: "user_judge", name: "Judge", email: "judge@test.in", role: "JUDGE" });
    const row = { roundId: round.id, teamId, judgeUserId: "user_judge", scoresJson: { problem: 8 }, weightedTotal: 8000 };
    await db.insert(schema.evaluations).values(row);
    expect(await violated(db.insert(schema.evaluations).values(row))).toBe("evaluations_round_team_judge_unique");
  });

  it("keeps a person in only one team, case-insensitively", async () => {
    const [other] = await db
      .insert(schema.teams)
      .values({ teamCode: "YRC27-002", name: "Beta", trackId, leaderId, inviteCode: "INV002" })
      .returning();
    await db.insert(schema.teamMembers).values({ teamId, fullName: "Asha", email: "asha@test.in" });
    expect(
      await violated(db.insert(schema.teamMembers).values({ teamId: other.id, fullName: "Asha", email: "ASHA@test.in" })),
    ).toBe("team_members_email_unique");
  });

  it("allows only one leader row per team", async () => {
    await db.insert(schema.teamMembers).values({ teamId, fullName: "Lead", email: "lead@test.in", isLeader: true });
    expect(
      await violated(db.insert(schema.teamMembers).values({ teamId, fullName: "Ravi", email: "ravi@test.in", isLeader: true })),
    ).toBe("team_members_one_leader");
  });

  it("grants each entitlement to a member only once (duplicate-scan protection)", async () => {
    const [member] = await db.select().from(schema.teamMembers).where(eq(schema.teamMembers.email, "asha@test.in"));
    await db.insert(schema.entitlements).values({ teamMemberId: member.id, entitlementType: "LUNCH" });
    expect(
      await violated(db.insert(schema.entitlements).values({ teamMemberId: member.id, entitlementType: "LUNCH" })),
    ).toBe("entitlements_member_type_unique");
  });

  it("rejects GST outside 0–28 % and inverted team sizes", async () => {
    expect(
      await violated(db.insert(schema.tracks).values({ slug: "bad-gst", name: "x", pricingMode: "PER_TEAM", basePricePaise: 1, gstPercent: 50 })),
    ).toBe("tracks_gst_range");
    expect(
      await violated(
        db.insert(schema.tracks).values({ slug: "bad-size", name: "x", pricingMode: "PER_TEAM", basePricePaise: 1, minTeamSize: 4, maxTeamSize: 2 }),
      ),
    ).toBe("tracks_team_size");
  });

  it("stores event dates in IST correctly", async () => {
    const [row] = await db.execute<{ opens: string }>(
      sql`select to_char(registration_opens_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as opens from event_settings`,
    ).then((r) => r.rows);
    expect(row.opens).toBe("2026-12-10 00:00");
  });
});
