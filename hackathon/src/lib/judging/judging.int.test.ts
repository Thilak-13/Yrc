/** Judging on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("judging (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { getEntryForJudge, getJudgeRounds, getRoundQueue, roundEntries, saveEvaluation } = await import("./judging");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const r: Record<number, typeof schema.rounds.$inferSelect> = {};
  const judge = { id: "u_judge", role: "JUDGE" };
  const afterR1 = new Date("2027-01-21T00:00:00Z");
  const scores = { problem: 8, innovation: 9, feasibility: 7 };

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
    for (const row of await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, track.id))) r[row.orderIndex] = row;
    const people = ["lead1", "lead2", "lead3", "lead4", "judge", "judge2", "mentor"].map((n) => ({
      id: `u_${n}`,
      name: n,
      email: `${n}@t.in`,
      role: (n.startsWith("judge") ? "JUDGE" : n === "mentor" ? "MENTOR" : "PARTICIPANT") as "JUDGE" | "MENTOR" | "PARTICIPANT",
    }));
    await db.insert(schema.user).values(people);
    const locked = new Date("2027-01-15T10:00:00Z");
    const teams = await db
      .insert(schema.teams)
      .values([
        { teamCode: "YRC27-402", name: "Beta Builders", trackId: track.id, leaderId: "u_lead2", inviteCode: "INV00402", paymentStatus: "PAID", abstractText: "Beta idea", abstractLockedAt: locked },
        { teamCode: "YRC27-401", name: "Alpha Squad", trackId: track.id, leaderId: "u_lead1", inviteCode: "INV00401", paymentStatus: "PAID", abstractText: "**Alpha** idea", abstractLockedAt: locked },
        { teamCode: "YRC27-403", name: "Draft Only", trackId: track.id, leaderId: "u_lead3", inviteCode: "INV00403", paymentStatus: "PAID", abstractText: "not locked" },
        { teamCode: "YRC27-404", name: "Never Paid", trackId: track.id, leaderId: "u_lead4", inviteCode: "INV00404", abstractLockedAt: locked },
      ])
      .returning();
    const byCode = Object.fromEntries(teams.map((t) => [t.teamCode, t]));
    await db.insert(schema.teamMembers).values([
      { teamId: byCode["YRC27-401"].id, fullName: "Asha Rao", email: "lead1@t.in", institution: "EEC", isLeader: true, userId: "u_lead1" },
      { teamId: byCode["YRC27-402"].id, fullName: "Bala K", email: "lead2@t.in", institution: "SRM", isLeader: true, userId: "u_lead2" },
    ]);
    await db.insert(schema.submissions).values([
      { teamId: byCode["YRC27-401"].id, roundId: r[3].id, repoUrl: "https://github.com/alpha/app" },
      { teamId: byCode["YRC27-402"].id, roundId: r[3].id, notes: "Nothing to judge yet" },
    ]);
  });
  afterAll(() => pool.end());

  it("counts locked, paid abstracts in Round 1 and submissions with something to judge later", async () => {
    expect((await roundEntries(r[1])).map((e) => e.teamCode)).toEqual(["YRC27-401", "YRC27-402"]);
    expect((await roundEntries(r[3])).map((e) => e.teamCode)).toEqual(["YRC27-401"]);
  });

  it("withholds team names and people in blind rounds only", async () => {
    const blind = await getRoundQueue(r[1].id, judge.id);
    expect(blind?.entries.map((e) => e.teamName)).toEqual([null, null]);
    const entry = await getEntryForJudge(r[1].id, "YRC27-401", judge.id);
    expect(entry).toMatchObject({ entry: { teamCode: "YRC27-401", teamName: null }, people: null, abstract: "**Alpha** idea", position: 1, total: 2 });
    const open = await getEntryForJudge(r[3].id, "YRC27-401", judge.id); // Round 3 isn't blind
    expect(open).toMatchObject({ entry: { teamName: "Alpha Squad" }, people: [{ fullName: "Asha Rao", institution: "EEC" }], submission: { repoUrl: "https://github.com/alpha/app" } });
  });

  it("only lets judges score, and only once the round has closed", async () => {
    expect(await saveEvaluation({ id: "u_mentor", role: "MENTOR" }, r[1].id, "YRC27-401", { scores, feedback: "" }, afterR1)).toMatchObject({ ok: false, error: expect.stringMatching(/Only judges/) });
    expect(await saveEvaluation(judge, r[1].id, "YRC27-401", { scores, feedback: "" }, new Date("2027-01-10T00:00:00Z"))).toMatchObject({ ok: false, error: expect.stringMatching(/Judging opens/) });
    expect(await saveEvaluation(judge, r[1].id, "YRC27-403", { scores, feedback: "" }, afterR1)).toMatchObject({ ok: false, error: expect.stringMatching(/no entry/) });
    expect(await saveEvaluation(judge, r[1].id, "YRC27-401", { scores: { problem: 8 }, feedback: "" }, afterR1)).toMatchObject({ ok: false });
  });

  it("saves the weighted total and updates it in place when re-scored", async () => {
    expect(await saveEvaluation(judge, r[1].id, "YRC27-401", { scores, feedback: "  Strong problem framing  " }, afterR1)).toEqual({ ok: true, total: 8100 });
    expect(await saveEvaluation(judge, r[1].id, "YRC27-401", { scores: { ...scores, innovation: 10 }, feedback: "" }, afterR1)).toEqual({ ok: true, total: 8500 });
    const rows = await db.select().from(schema.evaluations).where(eq(schema.evaluations.judgeUserId, judge.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ weightedTotal: 8500, privateFeedback: null, scoresJson: { problem: 8, innovation: 10, feasibility: 7 } });
  });

  it("tracks each judge's progress and points to the next unscored entry", async () => {
    const mine = (await getJudgeRounds(judge.id, afterR1)).find((x) => x.id === r[1].id);
    expect(mine).toMatchObject({ entries: 2, scoredByMe: 1, judgingOpen: true, isBlind: true });
    const other = (await getJudgeRounds("u_judge2", afterR1)).find((x) => x.id === r[1].id);
    expect(other?.scoredByMe).toBe(0);
    expect((await getEntryForJudge(r[1].id, "YRC27-401", judge.id))?.nextUnscoredCode).toBe("YRC27-402");
    expect((await getEntryForJudge(r[1].id, "YRC27-402", judge.id))?.mine).toBeNull();
  });
});
