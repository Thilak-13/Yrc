/** Shortlisting on a disposable database (TEST_DATABASE_URL). Emails go to the dev console. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("shortlisting (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { getRoundStandings, publishShortlist } = await import("./shortlist");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const r: Record<number, typeof schema.rounds.$inferSelect> = {};
  const team: Record<string, string> = {};
  const afterR1 = new Date("2027-01-21T00:00:00Z");
  const stage = async (code: string) => (await db.query.teams.findFirst({ where: eq(schema.teams.teamCode, code) }))!.stageStatus;

  /** Recipients of dev-console emails sent while `fn` runs. */
  async function recipients<T>(fn: () => Promise<T>) {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    const result = await fn();
    const to = spy.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("[dev-mailer] email to ")).map((l) => l.split(" ")[3].replace(/:$/, ""));
    spy.mockRestore();
    return { result, to: to.sort() };
  }

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
    for (const row of await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, track.id))) r[row.orderIndex] = row;
    const codes = ["A", "B", "C", "D", "E"];
    await db.insert(schema.user).values([
      ...codes.map((c) => ({ id: `u_${c}`, name: `Lead ${c}`, email: `${c.toLowerCase()}@t.in` })),
      { id: "u_j1", name: "Judge One", email: "j1@t.in", role: "JUDGE" as const },
      { id: "u_j2", name: "Judge Two", email: "j2@t.in", role: "JUDGE" as const },
      { id: "u_j3", name: "Judge Three", email: "j3@t.in", role: "JUDGE" as const },
    ]);
    const locked = new Date("2027-01-15T00:00:00Z");
    for (const c of codes) {
      const [t] = await db
        .insert(schema.teams)
        .values({ teamCode: `YRC27-50${codes.indexOf(c) + 1}`, name: `Team ${c}`, trackId: track.id, leaderId: `u_${c}`, inviteCode: `INVITE5${codes.indexOf(c)}`, paymentStatus: "PAID", abstractLockedAt: c === "E" ? null : locked, abstractText: "idea" })
        .returning();
      team[c] = t.id;
      await db.insert(schema.teamMembers).values({ teamId: t.id, fullName: `Lead ${c}`, email: `${c.toLowerCase()}@t.in`, isLeader: true, userId: `u_${c}` });
    }
    // Judge 1 is harsh, judge 2 generous; they scored different teams. Team E never entered.
    const ev = (judge: string, c: string, total: number) => ({ roundId: r[1].id, teamId: team[c], judgeUserId: judge, scoresJson: {}, weightedTotal: total });
    await db.insert(schema.evaluations).values([ev("u_j1", "A", 6000), ev("u_j1", "B", 4000), ev("u_j2", "B", 9500), ev("u_j2", "C", 8500), ev("u_j2", "D", 9000)]);
  });
  afterAll(() => pool.end());

  it("ranks every candidate, including eligible teams that didn't enter, and shows judge progress", async () => {
    const s = (await getRoundStandings(r[1].id, afterR1))!;
    expect(s.entries).toBe(4);
    expect(s.rows.map((x) => [x.teamCode, x.judges, x.entered])).toEqual([
      ["YRC27-501", 1, true],
      ["YRC27-502", 2, true],
      ["YRC27-503", 1, true],
      ["YRC27-504", 1, true],
      ["YRC27-505", 0, false],
    ]);
    expect(s.progress).toEqual([
      { id: "u_j2", name: "Judge Two", scored: 3 },
      { id: "u_j1", name: "Judge One", scored: 2 },
      { id: "u_j3", name: "Judge Three", scored: 0 },
    ]);
    expect(s.passStage).toBe("ROUND_1_PASSED");
    expect(s.blocker).toBeNull();
  });

  it("refuses while the round is still open for submissions", async () => {
    expect(await publishShortlist(r[1].id, { advance: 2, rankBy: "average", markOthers: true, notify: false }, new Date("2027-01-10T00:00:00Z"))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/still open/),
    });
  });

  it("publishes: the top N advance, the rest are marked out, and only entrants are emailed", async () => {
    const { result, to } = await recipients(() => publishShortlist(r[1].id, { advance: 2, rankBy: "normalised", markOthers: true, notify: true }, afterR1));
    expect(result).toEqual({ ok: true, advanced: 2, notAdvanced: 3, changed: 5, emailed: 4 });
    // Normalised (z per judge): A +1, B (−1 + 1.22)/2 ≈ +0.11, D 0, C −1.22. Top two: A and B.
    expect([await stage("YRC27-501"), await stage("YRC27-502")]).toEqual(["ROUND_1_PASSED", "ROUND_1_PASSED"]);
    expect([await stage("YRC27-503"), await stage("YRC27-504"), await stage("YRC27-505")]).toEqual(["ELIMINATED", "ELIMINATED", "ELIMINATED"]);
    expect(to).toEqual(["a@t.in", "b@t.in", "c@t.in", "d@t.in"]); // E never entered
    expect((await db.query.rounds.findFirst({ where: eq(schema.rounds.id, r[1].id) }))?.shortlistedAt).toEqual(afterR1);
  });

  it("publishing again with another cut-off puts teams back where they stood", async () => {
    const res = await publishShortlist(r[1].id, { advance: 3, rankBy: "average", markOthers: false, notify: false }, afterR1);
    expect(res).toMatchObject({ ok: true, advanced: 3 });
    // By average: D 90, C 85, B 67.5, A 60. Top three: D, C, B.
    expect([await stage("YRC27-504"), await stage("YRC27-503"), await stage("YRC27-502")]).toEqual(["ROUND_1_PASSED", "ROUND_1_PASSED", "ROUND_1_PASSED"]);
    expect(await stage("YRC27-501")).toBe("REGISTERED"); // not out: markOthers was off
    expect(await stage("YRC27-505")).toBe("ELIMINATED"); // didn't enter, already out, no longer a candidate
  });

  it("locks an earlier shortlist once a later round's is out", async () => {
    await db.update(schema.rounds).set({ shortlistedAt: new Date("2027-01-29T17:00:00Z") }).where(eq(schema.rounds.id, r[2].id));
    expect(await publishShortlist(r[1].id, { advance: 1, rankBy: "average", markOthers: false, notify: false }, afterR1)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Round 2 — Mid-Point Prototype's shortlist is already out/),
    });
  });
});
