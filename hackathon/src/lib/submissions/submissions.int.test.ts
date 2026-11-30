/** Submission rules on a disposable database (TEST_DATABASE_URL). GitHub is stubbed; storage is off. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("submissions (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { and, eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { getTeamRounds, requestUpload, saveSubmission } = await import("./submissions");
  const { verifyClosedRoundRepos } = await import("./verify");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const r: Record<number, typeof schema.rounds.$inferSelect> = {};
  const ids: Record<string, string> = {};
  let headCommitAt = "2027-01-29T16:00:00Z";
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify([{ sha: "f00dcafe1234", commit: { committer: { date: headCommitAt } } }]), { status: 200 }));

  // Round 2 (seeded): 29 Jan 2027, 8–10 PM IST = 14:30–16:30 UTC.
  const during = new Date("2027-01-29T15:00:00Z");
  const afterClose = new Date("2027-01-29T16:35:00Z");
  const good = { repoUrl: "https://github.com/yrc-eec/lifeline.git/", liveDemoUrl: "", deckUrl: "https://drive.google.com/file/d/abc", videoUrl: "", notes: "Login: demo / demo" };

  const team = (code: string) => db.query.teams.findFirst({ where: eq(schema.teams.teamCode, code) });
  const submission = (teamId: string, roundId: string) =>
    db.query.submissions.findFirst({ where: and(eq(schema.submissions.teamId, teamId), eq(schema.submissions.roundId, roundId)) });

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
    for (const row of await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, track.id))) r[row.orderIndex] = row;
    await db.insert(schema.user).values([
      { id: "u_lead", name: "Sana", email: "sana@t.in" },
      { id: "u_mem", name: "Kiran", email: "kiran@t.in" },
      { id: "u_unpaid", name: "Ravi", email: "ravi@t.in" },
    ]);
    const [paid, unpaid] = await db
      .insert(schema.teams)
      .values([
        { teamCode: "YRC27-301", name: "Lifeline", trackId: track.id, leaderId: "u_lead", inviteCode: "INVITE31", paymentStatus: "PAID" },
        { teamCode: "YRC27-302", name: "Unpaid", trackId: track.id, leaderId: "u_unpaid", inviteCode: "INVITE32" },
      ])
      .returning();
    ids.paid = paid.id;
    ids.unpaid = unpaid.id;
    await db.insert(schema.teamMembers).values([
      { teamId: paid.id, fullName: "Sana", email: "sana@t.in", isLeader: true, userId: "u_lead" },
      { teamId: paid.id, fullName: "Kiran", email: "kiran@t.in", userId: "u_mem" },
      { teamId: unpaid.id, fullName: "Ravi", email: "ravi@t.in", isLeader: true, userId: "u_unpaid" },
    ]);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await pool.end();
  });

  it("keeps Round 1 for the abstract and enforces the window on the server clock", async () => {
    expect(await saveSubmission("u_lead", r[1].id, good, during)).toMatchObject({ ok: false, error: expect.stringMatching(/idea abstract/) });
    expect(await saveSubmission("u_lead", r[2].id, good, new Date("2027-01-29T14:29:59Z"))).toMatchObject({ ok: false, error: expect.stringMatching(/opens/) });
    expect(await saveSubmission("u_lead", r[2].id, good, afterClose)).toMatchObject({ ok: false, error: expect.stringMatching(/closed/) });
    expect(await saveSubmission("u_unpaid", r[2].id, good, during)).toMatchObject({ ok: false, error: expect.stringMatching(/payment/) });
  });

  it("validates links and needs at least one thing to judge", async () => {
    const bad = await saveSubmission("u_mem", r[2].id, { ...good, repoUrl: "https://gitlab.com/x/y", liveDemoUrl: "http://insecure.example" }, during);
    expect(bad).toMatchObject({ ok: false, fieldErrors: { repoUrl: expect.stringMatching(/GitHub/), liveDemoUrl: expect.stringMatching(/https/) } });
    const empty = await saveSubmission("u_mem", r[2].id, { repoUrl: "", liveDemoUrl: "", deckUrl: "", videoUrl: "", notes: "just notes" }, during);
    expect(empty).toMatchObject({ ok: false, error: expect.stringMatching(/at least one/) });
  });

  it("lets any member save, normalises the repository and checks that it's public", async () => {
    expect(await saveSubmission("u_mem", r[2].id, good, during)).toEqual({ ok: true });
    const s = await submission(ids.paid, r[2].id);
    expect(s).toMatchObject({ repoUrl: "https://github.com/yrc-eec/lifeline", deckUrl: "https://drive.google.com/file/d/abc", submittedByUserId: "u_mem", repoCheckStatus: "FOUND" });
    expect(s?.verifiedCommitSha).toBeNull(); // only recorded after the freeze
  });

  it("re-checks when the repository changes, then records the head commit after the freeze", async () => {
    await db.update(schema.submissions).set({ repoCheckStatus: "UNREACHABLE" }).where(eq(schema.submissions.teamId, ids.paid));
    expect(await saveSubmission("u_lead", r[2].id, { ...good, repoUrl: "https://github.com/yrc-eec/lifeline-v2" }, during)).toEqual({ ok: true });
    expect((await submission(ids.paid, r[2].id))?.repoCheckStatus).toBe("FOUND");

    expect(await verifyClosedRoundRepos(afterClose)).toEqual({ checked: 1 });
    expect(await submission(ids.paid, r[2].id)).toMatchObject({ repoCheckStatus: "VERIFIED", verifiedCommitSha: "f00dcafe1234", verifiedCommitAt: new Date(headCommitAt) });
    expect(await verifyClosedRoundRepos(new Date(afterClose.getTime() + 60_000))).toEqual({ checked: 0 }); // done once
  });

  it("flags a head commit dated after the freeze", async () => {
    headCommitAt = "2027-01-29T16:31:00Z";
    await db.update(schema.submissions).set({ repoCheckedAt: null }).where(eq(schema.submissions.teamId, ids.paid));
    await verifyClosedRoundRepos(afterClose);
    expect((await submission(ids.paid, r[2].id))?.repoCheckStatus).toBe("LATE_COMMITS");
  });

  it("follows earlier shortlists and eliminations", async () => {
    const r3during = new Date("2027-01-30T00:00:00Z"); // Round 3: 5–7 AM IST on 30 Jan
    await db.update(schema.rounds).set({ shortlistedAt: new Date("2027-01-29T17:00:00Z") }).where(eq(schema.rounds.id, r[2].id));
    expect(await saveSubmission("u_lead", r[3].id, good, r3during)).toMatchObject({ ok: false, error: expect.stringMatching(/shortlisted in Round 2/) });
    await db.update(schema.teams).set({ stageStatus: "ROUND_2_PASSED" }).where(eq(schema.teams.id, ids.paid));
    expect(await saveSubmission("u_lead", r[3].id, good, r3during)).toEqual({ ok: true });
    await db.update(schema.teams).set({ stageStatus: "ELIMINATED" }).where(eq(schema.teams.id, ids.paid));
    expect(await saveSubmission("u_lead", r[3].id, good, r3during)).toMatchObject({ ok: false, error: expect.stringMatching(/wasn't shortlisted/) });
    await db.update(schema.teams).set({ stageStatus: "ROUND_2_PASSED" }).where(eq(schema.teams.id, ids.paid));
  });

  it("describes every round for the team page", async () => {
    const t = (await team("YRC27-301"))!;
    const rows = await getTeamRounds(t, new Date("2027-01-30T00:00:00Z"));
    expect(rows.map((x) => [x.orderIndex, x.phase, x.isAbstract, x.entered, x.outcome])).toEqual([
      [1, "CLOSED", true, false, "PENDING"],
      [2, "CLOSED", false, true, "ADVANCED"],
      [3, "OPEN", false, true, "PENDING"],
    ]);
    expect(rows[1].submission).toMatchObject({ savedBy: "Sana", repoCheckStatus: "LATE_COMMITS" });
  });

  it("says plainly when uploads aren't configured", async () => {
    expect(await requestUpload("u_lead", r[3].id, "deck", { name: "deck.pdf", type: "application/pdf", size: 1000 })).toEqual({
      ok: false,
      error: "File uploads aren't switched on yet. Paste a link instead.",
    });
  });
});
