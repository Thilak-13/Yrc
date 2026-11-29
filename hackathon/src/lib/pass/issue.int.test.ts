/** Participant pass integration tests on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported
process.env.QR_SIGNING_SECRET = "p".repeat(64);

describe.skipIf(!url)("participant pass (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { getPassForUser, passQrSvg, passShortCode } = await import("./issue");
  const { passTokenHash, verifyPassToken } = await import("./token");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });

  async function makeTeam(code: string, leaderId: string, paid: boolean, extraMember?: { userId: string; name: string }) {
    await db.insert(schema.user).values({ id: leaderId, name: leaderId, email: `${leaderId}@t.in` });
    if (extraMember) await db.insert(schema.user).values({ id: extraMember.userId, name: extraMember.name, email: `${extraMember.userId}@t.in` });
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
    const [team] = await db
      .insert(schema.teams)
      .values({ teamCode: code, name: `Team ${code}`, trackId: track.id, leaderId, inviteCode: code.replace("-", "").padStart(8, "Z").slice(-8), paymentStatus: paid ? "PAID" : "UNPAID" })
      .returning();
    const rows = [
      { teamId: team.id, userId: leaderId, fullName: `Lead ${code}`, email: `${leaderId}@t.in`, isLeader: true, institution: "EEC", dietaryPref: "VEG" as const, tshirtSize: "M" },
      ...(extraMember
        ? [{ teamId: team.id, userId: extraMember.userId, fullName: extraMember.name, email: `${extraMember.userId}@t.in`, isLeader: false, institution: "EEC", dietaryPref: "JAIN" as const, tshirtSize: "L" }]
        : []),
    ];
    const members = await db.insert(schema.teamMembers).values(rows).returning();
    if (paid) {
      await db.insert(schema.entitlements).values(
        members.flatMap((m) => [
          { teamMemberId: m.id, entitlementType: "GATE_CHECKIN" as const },
          { teamMemberId: m.id, entitlementType: "LUNCH" as const },
        ]),
      );
    }
    return { team, members };
  }

  let paidTeam: Awaited<ReturnType<typeof makeTeam>>;
  let otherTeam: Awaited<ReturnType<typeof makeTeam>>;

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    paidTeam = await makeTeam("YRC27-201", "lead_p", true, { userId: "member_p", name: "Meera" });
    otherTeam = await makeTeam("YRC27-202", "lead_q", true);
    await makeTeam("YRC27-203", "lead_u", false);
  });
  afterAll(() => pool.end());

  it("gives a paid member a token that verifies back to their own member id", async () => {
    const pass = await getPassForUser("member_p");
    expect(pass.state).toBe("READY");
    if (pass.state !== "READY") return;
    const meera = paidTeam.members.find((m) => m.userId === "member_p")!;
    expect(verifyPassToken(pass.token)).toBe(meera.id);
    expect(pass.member.fullName).toBe("Meera");
    expect(pass.member.dietaryPref).toBe("JAIN");
    expect(pass.team).toMatchObject({ teamCode: "YRC27-201", paymentStatus: "PAID", trackName: "Health & Humanitarian Tech" });
    expect(pass.shortCode).toBe(passShortCode("YRC27-201", meera.id));
    expect(pass.entitlements.map((e) => e.type)).toEqual(["GATE_CHECKIN", "LUNCH"]);
    expect(pass.entitlements.every((e) => e.redeemedAt === null)).toBe(true);
  });

  it("stores sha256(token) on that member's entitlements only", async () => {
    const pass = await getPassForUser("member_p");
    if (pass.state !== "READY") throw new Error("expected READY");
    const mine = await db.select().from(schema.entitlements).where(eq(schema.entitlements.teamMemberId, pass.member.id));
    expect(mine).toHaveLength(2);
    for (const e of mine) expect(e.qrTokenHash).toBe(passTokenHash(pass.token));
    const leader = paidTeam.members.find((m) => m.isLeader)!;
    const leaderRows = await db.select().from(schema.entitlements).where(eq(schema.entitlements.teamMemberId, leader.id));
    expect(leaderRows.every((e) => e.qrTokenHash === null)).toBe(true); // the leader hasn't opened their pass yet
  });

  it("is idempotent: same token and hash on every call", async () => {
    const a = await getPassForUser("member_p");
    const b = await getPassForUser("member_p");
    if (a.state !== "READY" || b.state !== "READY") throw new Error("expected READY");
    expect(b.token).toBe(a.token);
    const rows = await db.select().from(schema.entitlements).where(eq(schema.entitlements.teamMemberId, a.member.id));
    expect(new Set(rows.map((r) => r.qrTokenHash))).toEqual(new Set([passTokenHash(a.token)]));
  });

  it("shows redemption times once entitlements are used", async () => {
    const pass = await getPassForUser("member_p");
    if (pass.state !== "READY") throw new Error("expected READY");
    const at = new Date("2027-01-29T03:30:00Z");
    await db.update(schema.entitlements).set({ redeemedAt: at }).where(eq(schema.entitlements.teamMemberId, pass.member.id));
    const again = await getPassForUser("member_p");
    if (again.state !== "READY") throw new Error("expected READY");
    expect(again.entitlements.every((e) => e.redeemedAt?.getTime() === at.getTime())).toBe(true);
  });

  it("gives an unpaid team's member no token", async () => {
    const pass = await getPassForUser("lead_u");
    expect(pass.state).toBe("UNPAID");
    expect("token" in pass).toBe(false);
  });

  it("returns NO_TEAM for a user without a team", async () => {
    await db.insert(schema.user).values({ id: "loner", name: "Loner", email: "loner@t.in" });
    expect((await getPassForUser("loner")).state).toBe("NO_TEAM");
  });

  it("never hands one person another person's pass", async () => {
    const mine = await getPassForUser("lead_q");
    const theirs = await getPassForUser("member_p");
    if (mine.state !== "READY" || theirs.state !== "READY") throw new Error("expected READY");
    expect(verifyPassToken(mine.token)).toBe(otherTeam.members[0].id);
    expect(mine.token).not.toBe(theirs.token);
    expect(mine.member.id).not.toBe(theirs.member.id);
  });

  it("renders the QR code as an SVG", async () => {
    const pass = await getPassForUser("member_p");
    if (pass.state !== "READY") throw new Error("expected READY");
    const svg = await passQrSvg(pass.token);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<path");
  });
});
