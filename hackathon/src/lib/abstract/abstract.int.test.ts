/** Idea-abstract integration tests on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported

describe.skipIf(!url)("idea abstract (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { and, eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { getAbstractState, lockAbstract, saveAbstractDraft } = await import("./abstract");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const GOOD = "We help blood banks match donors to urgent requests in real time. ".repeat(6).trim(); // > 300 chars
  let trackId: string;
  let problemId: string;

  async function makeTeam(code: string, leaderId: string, opts: { paid?: boolean; problem?: boolean } = {}) {
    await db.insert(schema.user).values({ id: leaderId, name: leaderId, email: `${leaderId}@t.in` });
    const [team] = await db
      .insert(schema.teams)
      .values({
        teamCode: code,
        name: code,
        trackId,
        leaderId,
        inviteCode: code.replace("-", "").padStart(8, "Z").slice(-8),
        paymentStatus: opts.paid === false ? "UNPAID" : "PAID",
        problemStatementId: opts.problem === false ? null : problemId,
      })
      .returning();
    await db.insert(schema.teamMembers).values({ teamId: team.id, userId: leaderId, isLeader: true, fullName: leaderId, email: `${leaderId}@t.in` });
    return team;
  }
  const teamRow = async (id: string) => (await db.select().from(schema.teams).where(eq(schema.teams.id, id)))[0];

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
    trackId = track.id;
    const [ps] = await db.select().from(schema.problemStatements).where(eq(schema.problemStatements.code, "HHT-01"));
    problemId = ps.id;
    // Round 1 deadline in the future for these tests.
    await db
      .update(schema.rounds)
      .set({ opensAt: new Date(Date.now() - 86_400_000), closesAt: new Date(Date.now() + 86_400_000) })
      .where(and(eq(schema.rounds.trackId, trackId), eq(schema.rounds.orderIndex, 1)));
  });
  afterAll(() => pool.end());

  it("saves drafts of any length up to the maximum and normalises them", async () => {
    const team = await makeTeam("YRC27-201", "lead_draft");
    expect(await saveAbstractDraft("lead_draft", "  short draft\r\n  ")).toEqual({ ok: true });
    expect((await teamRow(team.id)).abstractText).toBe("short draft");
    expect((await saveAbstractDraft("lead_draft", "x".repeat(3001))).ok).toBe(false);
  });

  it("refuses to lock an abstract that is too short", async () => {
    const res = await lockAbstract("lead_draft");
    expect(res).toMatchObject({ ok: false });
    expect(!res.ok && res.error).toMatch(/at least 300/);
  });

  it("refuses to lock without a locked problem statement", async () => {
    const team = await makeTeam("YRC27-202", "lead_noprob", { problem: false });
    await saveAbstractDraft("lead_noprob", GOOD);
    const res = await lockAbstract("lead_noprob");
    expect(!res.ok && res.error).toMatch(/problem statement/);
    expect((await teamRow(team.id)).abstractLockedAt).toBeNull();
  });

  it("refuses non-leaders, including team members who aren't the lead", async () => {
    const team = await makeTeam("YRC27-203", "lead_x");
    await db.insert(schema.user).values({ id: "member_x", name: "m", email: "member_x@t.in" });
    await db.insert(schema.teamMembers).values({ teamId: team.id, userId: "member_x", fullName: "m", email: "member_x@t.in" });
    expect((await saveAbstractDraft("member_x", GOOD)).ok).toBe(false);
    expect((await lockAbstract("member_x")).ok).toBe(false);
    expect((await saveAbstractDraft("nobody", GOOD)).ok).toBe(false);
  });

  it("refuses unpaid teams", async () => {
    await makeTeam("YRC27-204", "lead_unpaid", { paid: false });
    const res = await saveAbstractDraft("lead_unpaid", GOOD);
    expect(!res.ok && res.error).toMatch(/payment/);
    expect((await lockAbstract("lead_unpaid")).ok).toBe(false);
  });

  it("locks a complete abstract once; afterwards it can't be edited or re-locked", async () => {
    const team = await makeTeam("YRC27-205", "lead_ok");
    expect(await saveAbstractDraft("lead_ok", GOOD)).toEqual({ ok: true });
    expect(await lockAbstract("lead_ok")).toEqual({ ok: true });
    const locked = await teamRow(team.id);
    expect(locked.abstractLockedAt).toBeInstanceOf(Date);

    const edit = await saveAbstractDraft("lead_ok", `${GOOD} changed`);
    expect(!edit.ok && edit.error).toMatch(/already submitted/);
    expect((await lockAbstract("lead_ok")).ok).toBe(false);
    const after = await teamRow(team.id);
    expect(after.abstractText).toBe(GOOD);
    expect(after.abstractLockedAt?.getTime()).toBe(locked.abstractLockedAt?.getTime());

    const state = await getAbstractState(team.id);
    expect(state).toMatchObject({ text: GOOD, paid: true, roundClosed: false, problem: { code: "HHT-01" } });
    expect(state?.lockedAt).toBeInstanceOf(Date);
  });

  it("serialises concurrent lock attempts so exactly one succeeds", async () => {
    await makeTeam("YRC27-206", "lead_race");
    await saveAbstractDraft("lead_race", GOOD);
    const results = await Promise.all(Array.from({ length: 5 }, () => lockAbstract("lead_race")));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("enforces the Round 1 deadline for saving and locking", async () => {
    const team = await makeTeam("YRC27-207", "lead_late");
    await saveAbstractDraft("lead_late", GOOD);
    await db
      .update(schema.rounds)
      .set({ opensAt: new Date(Date.now() - 2 * 86_400_000), closesAt: new Date(Date.now() - 60_000) })
      .where(and(eq(schema.rounds.trackId, trackId), eq(schema.rounds.orderIndex, 1)));
    const save = await saveAbstractDraft("lead_late", `${GOOD} late`);
    expect(!save.ok && save.error).toMatch(/deadline/);
    const lock = await lockAbstract("lead_late");
    expect(!lock.ok && lock.error).toMatch(/deadline/);
    expect((await teamRow(team.id)).abstractLockedAt).toBeNull();
    expect((await getAbstractState(team.id))?.roundClosed).toBe(true);
  });
});
