/** Problem-statement lock-in integration tests on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported

describe.skipIf(!url)("problem statement lock-in (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { lockProblemStatement, releaseProblemStatement, ProblemLockError } = await import("./lock");
  const { listProblemStatements } = await import("./queries");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const trackIds: Record<string, string> = {};
  const problemIds: Record<string, string> = {};
  let seq = 0;

  /** Creates a user + team (leader member only) on a track. */
  async function makeTeam(trackSlug: string, opts: { paid?: boolean } = {}) {
    const n = ++seq;
    const leaderId = `lead_${n}`;
    await db.insert(schema.user).values({ id: leaderId, name: `Lead ${n}`, email: `lead${n}@t.in` });
    const [team] = await db
      .insert(schema.teams)
      .values({
        teamCode: `YRC27-${String(n).padStart(3, "0")}`,
        name: `Team ${n}`,
        trackId: trackIds[trackSlug],
        leaderId,
        inviteCode: `INV${String(n).padStart(5, "0")}`,
        paymentStatus: opts.paid === false ? "UNPAID" : "PAID",
      })
      .returning();
    await db.insert(schema.teamMembers).values({ teamId: team.id, userId: leaderId, isLeader: true, fullName: `Lead ${n}`, email: `lead${n}@t.in` });
    return { leaderId, team };
  }
  const problem = async (code: string) => (await db.select().from(schema.problemStatements).where(eq(schema.problemStatements.code, code)))[0];

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    for (const t of await db.select().from(schema.tracks)) trackIds[t.slug] = t.id;
    for (const p of await db.select().from(schema.problemStatements)) problemIds[p.code] = p.id;
  });
  afterAll(() => pool.end());

  it("lets exactly maxTeams of 30 racing teams lock a capped problem", async () => {
    expect((await problem("HHT-01")).maxTeams).toBe(10);
    const teams = [];
    for (let i = 0; i < 30; i++) teams.push(await makeTeam("health-humanitarian"));

    const results = await Promise.allSettled(teams.map((t) => lockProblemStatement(t.leaderId, problemIds["HHT-01"])));
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter((r) => r.status === "rejected");
    expect(ok).toHaveLength(10);
    expect(refused).toHaveLength(20);
    for (const r of refused) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ProblemLockError);
      expect(String((r as PromiseRejectedResult).reason.message)).toMatch(/full/);
    }
    expect((await problem("HHT-01")).lockedCount).toBe(10);
    const holders = await db.select().from(schema.teams).where(eq(schema.teams.problemStatementId, problemIds["HHT-01"]));
    expect(holders).toHaveLength(10);
  });

  it("shows the full problem with zero slots left", async () => {
    const list = await listProblemStatements(trackIds["health-humanitarian"], { q: "HHT-01" });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ slotsLeft: 0, isFull: true });
  });

  it("switching moves one slot from the old problem to the new one; re-locking is a no-op", async () => {
    const [holder] = await db.select().from(schema.teams).where(eq(schema.teams.problemStatementId, problemIds["HHT-01"]));
    const before2 = (await problem("HHT-02")).lockedCount;
    const res = await lockProblemStatement(holder.leaderId, problemIds["HHT-02"]);
    expect(res).toMatchObject({ status: "locked", code: "HHT-02", switchedFrom: "HHT-01" });
    expect((await problem("HHT-01")).lockedCount).toBe(9);
    expect((await problem("HHT-02")).lockedCount).toBe(before2 + 1);

    const again = await lockProblemStatement(holder.leaderId, problemIds["HHT-02"]);
    expect(again.status).toBe("unchanged");
    expect((await problem("HHT-02")).lockedCount).toBe(before2 + 1);

    const released = await releaseProblemStatement(holder.leaderId);
    expect(released).toEqual({ status: "released", code: "HHT-02" });
    expect((await problem("HHT-02")).lockedCount).toBe(before2);
    expect((await releaseProblemStatement(holder.leaderId)).status).toBe("none");
  });

  it("refuses an unpaid team", async () => {
    const t = await makeTeam("health-humanitarian", { paid: false });
    await expect(lockProblemStatement(t.leaderId, problemIds["HHT-03"])).rejects.toThrow(/payment/);
  });

  it("refuses someone who is not a team lead", async () => {
    await db.insert(schema.user).values({ id: "member_only", name: "M", email: "member@t.in" });
    await expect(lockProblemStatement("member_only", problemIds["HHT-03"])).rejects.toThrow(/team lead/);
  });

  it("refuses a problem from another track", async () => {
    const t = await makeTeam("health-humanitarian");
    await expect(lockProblemStatement(t.leaderId, problemIds["OI-01"])).rejects.toThrow(/different track/);
  });

  it("refuses changes once the abstract is locked", async () => {
    const t = await makeTeam("health-humanitarian");
    await lockProblemStatement(t.leaderId, problemIds["HHT-03"]);
    await db.update(schema.teams).set({ abstractLockedAt: new Date() }).where(eq(schema.teams.id, t.team.id));
    await expect(lockProblemStatement(t.leaderId, problemIds["HHT-02"])).rejects.toThrow(/abstract is locked/);
    await expect(releaseProblemStatement(t.leaderId)).rejects.toThrow(/abstract is locked/);
  });

  it("refuses changes after Round 1 closes", async () => {
    const t = await makeTeam("health-humanitarian");
    const afterClose = new Date("2027-01-21T00:00:00+05:30");
    await expect(lockProblemStatement(t.leaderId, problemIds["HHT-03"], afterClose)).rejects.toThrow(/Round 1/);
  });

  it("refuses inactive problems", async () => {
    const t = await makeTeam("open-innovation");
    await db.update(schema.problemStatements).set({ isActive: false }).where(eq(schema.problemStatements.code, "OI-02"));
    await expect(lockProblemStatement(t.leaderId, problemIds["OI-02"])).rejects.toThrow(/isn't available/);
  });

  it("lets an uncapped problem accept many teams at once", async () => {
    expect((await problem("OI-03")).maxTeams).toBeNull();
    const teams = [];
    for (let i = 0; i < 25; i++) teams.push(await makeTeam("open-innovation"));
    const results = await Promise.allSettled(teams.map((t) => lockProblemStatement(t.leaderId, problemIds["OI-03"])));
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    expect((await problem("OI-03")).lockedCount).toBe(25);
    const list = await listProblemStatements(trackIds["open-innovation"], { q: "OI-03" });
    expect(list[0]).toMatchObject({ slotsLeft: null, isFull: false });
  });

  it("filters by domain, difficulty and literal search text", async () => {
    const health = trackIds["health-humanitarian"];
    expect((await listProblemStatements(health, { domain: "Humanitarian" })).map((p) => p.code)).toEqual(["HHT-03"]);
    expect((await listProblemStatements(health, { difficulty: "Hard" })).map((p) => p.code)).toEqual(["HHT-02"]);
    expect((await listProblemStatements(health, { q: "blood" })).map((p) => p.code)).toEqual(["HHT-01"]);
    expect(await listProblemStatements(health, { q: "%" })).toHaveLength(0);
  });
});
