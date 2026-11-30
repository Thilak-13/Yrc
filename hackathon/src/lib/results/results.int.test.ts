/** Awards, results and certificates on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("results and certificates (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { addAward, getPublicResults, listAwards, removeAward, setResultsPublished, setShowcaseConsent } = await import("./awards");
  const { CERT_CODE_PATTERN, certificatesForUser, getCertificateByCode, issueCertificates } = await import("./certificates");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
    const [round] = await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, track.id)).limit(1);
    await db.insert(schema.user).values([
      { id: "u_win", name: "Wina Lead", email: "win@t.in" },
      { id: "u_mate", name: "Mate Two", email: "mate@t.in" },
      { id: "u_fin", name: "Fin Lead", email: "fin@t.in" },
      { id: "u_judge", name: "Dr. Judge", email: "judge@t.in", role: "JUDGE" },
      { id: "u_mentor", name: "Mentor M", email: "mentor@t.in", role: "MENTOR" },
    ]);
    const [win, fin] = await db
      .insert(schema.teams)
      .values([
        { teamCode: "YRC27-601", name: "Winners Inc", trackId: track.id, leaderId: "u_win", inviteCode: "INVITE61", paymentStatus: "PAID", stageStatus: "FINALIST" },
        { teamCode: "YRC27-602", name: "Almost There", trackId: track.id, leaderId: "u_fin", inviteCode: "INVITE62", paymentStatus: "PAID", stageStatus: "FINALIST" },
      ])
      .returning();
    ids.win = win.id;
    ids.fin = fin.id;
    const members = await db
      .insert(schema.teamMembers)
      .values([
        { teamId: win.id, fullName: "Wina Lead", email: "win@t.in", isLeader: true, userId: "u_win" },
        { teamId: win.id, fullName: "Mate Two", email: "mate@t.in", userId: "u_mate" },
        { teamId: win.id, fullName: "Never Signed In", email: "ghost@t.in" },
        { teamId: fin.id, fullName: "Fin Lead", email: "fin@t.in", isLeader: true, userId: "u_fin" },
      ])
      .returning();
    // Only the winning lead and the ghost member checked in at the gate.
    const lead = members.find((m) => m.fullName === "Wina Lead")!;
    const ghost = members.find((m) => m.fullName === "Never Signed In")!;
    await db.insert(schema.entitlements).values([
      { teamMemberId: lead.id, entitlementType: "GATE_CHECKIN", qrTokenHash: "h1", redeemedAt: new Date() },
      { teamMemberId: ghost.id, entitlementType: "GATE_CHECKIN", qrTokenHash: "h2", redeemedAt: new Date() },
    ]);
    await db.insert(schema.submissions).values({ teamId: win.id, roundId: round.id, repoUrl: "https://github.com/win/app", liveDemoUrl: "https://win.app" });
  });
  afterAll(() => pool.end());

  it("manages awards and won't publish an empty results page", async () => {
    expect(await setResultsPublished(true)).toMatchObject({ ok: false });
    expect(await addAward({ teamId: ids.win, title: "  Winner " })).toEqual({ ok: true });
    expect(await addAward({ teamId: ids.win, title: "Winner" })).toMatchObject({ ok: false, error: expect.stringMatching(/already/) });
    expect(await addAward({ teamId: ids.fin, title: "First runner-up" })).toEqual({ ok: true });
    expect(await addAward({ teamId: ids.fin, title: "X" })).toMatchObject({ ok: false });
    const extra = await addAward({ teamId: ids.fin, title: "People's choice", rank: 9 });
    expect(extra).toEqual({ ok: true });
    expect((await listAwards()).map((a) => [a.rank, a.title])).toEqual([
      [1, "Winner"],
      [2, "First runner-up"],
      [9, "People's choice"],
    ]);
    await removeAward((await listAwards()).at(-1)!.id);
    expect(await listAwards()).toHaveLength(2);
  });

  it("keeps results private until published, and shows people and links only with consent", async () => {
    expect(await getPublicResults()).toBeNull();
    expect(await setResultsPublished(true)).toEqual({ ok: true });
    let pub = (await getPublicResults())!;
    expect(pub.awards[0]).toMatchObject({ title: "Winner", teamName: "Winners Inc", members: null, repoUrl: null });
    expect(await setShowcaseConsent("u_mate", true)).toMatchObject({ ok: false }); // only the lead decides
    expect(await setShowcaseConsent("u_win", true)).toEqual({ ok: true });
    pub = (await getPublicResults())!;
    expect(pub.awards[0]).toMatchObject({ members: ["Wina Lead", "Mate Two", "Never Signed In"], repoUrl: "https://github.com/win/app", demoUrl: "https://win.app" });
  });

  it("issues each kind of certificate once, however many times it runs", async () => {
    const first = await issueCertificates({ participation: "checked-in", notify: false });
    // Participation: 2 checked in. Finalist: 4 members of finalist teams. Winner: 3 (Winner) + 1 (runner-up). Staff: 1 + 1.
    expect(first.byCategory).toEqual({ PARTICIPATION: 2, FINALIST: 4, WINNER: 4, JUDGE: 1, MENTOR: 1 });
    expect(await issueCertificates({ participation: "checked-in", notify: false })).toMatchObject({ created: 0 });
    const more = await issueCertificates({ participation: "all-paid", notify: false });
    expect(more.byCategory).toEqual({ PARTICIPATION: 2, FINALIST: 0, WINNER: 0, JUDGE: 0, MENTOR: 0 });
  });

  it("finds a person's certificates and verifies codes", async () => {
    const mine = await certificatesForUser("u_win");
    expect(mine.map((c) => [c.category, c.awardTitle])).toEqual([
      ["WINNER", "Winner"],
      ["FINALIST", null],
      ["PARTICIPATION", null],
    ]);
    expect(mine.every((c) => CERT_CODE_PATTERN.test(c.certCode))).toBe(true);
    expect((await certificatesForUser("u_judge")).map((c) => c.category)).toEqual(["JUDGE"]);
    const found = await getCertificateByCode(` ${mine[0].certCode.toLowerCase()} `);
    expect(found).toMatchObject({ recipientName: "Wina Lead", teamName: "Winners Inc", teamCode: "YRC27-601" });
    expect(await getCertificateByCode("YRC27-AAAA-AAAA")).toBeNull();
    expect(await getCertificateByCode("'; drop table certificates; --")).toBeNull();
    await db.update(schema.certificates).set({ revokedAt: new Date() }).where(eq(schema.certificates.certCode, mine[0].certCode));
    expect((await getCertificateByCode(mine[0].certCode))?.revokedAt).toBeInstanceOf(Date);
    expect((await certificatesForUser("u_win")).map((c) => c.category)).toEqual(["FINALIST", "PARTICIPATION"]);
  });
});
