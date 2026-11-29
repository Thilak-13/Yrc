/** Scanner redemption integration tests on a disposable database (TEST_DATABASE_URL). */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported
process.env.QR_SIGNING_SECRET = "q".repeat(64);

describe.skipIf(!url)("scanner redemption (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { issuePassToken } = await import("@/lib/pass/token");
  const { redeemPass, getScanCounts } = await import("./redeem");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const VOLUNTEER = "vol_1";
  const m: Record<string, string> = {}; // member ids by name
  const t: Record<string, string> = {}; // team ids by code

  type Ent = (typeof schema.entitlementTypeEnum.enumValues)[number];

  async function makeTeam(opts: {
    code: string;
    paid: boolean;
    stage?: "REGISTERED" | "FINALIST";
    members: { name: string; ents: Ent[] }[];
  }) {
    const leaderId = `lead_${opts.code}`;
    await db.insert(schema.user).values({ id: leaderId, name: leaderId, email: `${leaderId}@t.in` });
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
    const [team] = await db
      .insert(schema.teams)
      .values({
        teamCode: opts.code,
        name: `Team ${opts.code}`,
        trackId: track.id,
        leaderId,
        inviteCode: opts.code.replace("-", "").padStart(8, "X").slice(-8),
        paymentStatus: opts.paid ? "PAID" : "UNPAID",
        stageStatus: opts.stage ?? "REGISTERED",
      })
      .returning();
    t[opts.code] = team.id;

    let orderId: string | null = null;
    if (opts.paid) {
      const [order] = await db
        .insert(schema.orders)
        .values({
          teamId: team.id, payerUserId: leaderId, subtotalPaise: 30_000, gstPaise: 5_400, totalPaise: 35_400,
          status: "PAID", razorpayOrderId: `order_${opts.code}`, razorpayPaymentId: `pay_${opts.code}`, paidAt: new Date(),
        })
        .returning();
      orderId = order.id;
    }

    for (const [i, mem] of opts.members.entries()) {
      const [row] = await db
        .insert(schema.teamMembers)
        .values({
          teamId: team.id, fullName: mem.name, email: `${mem.name.toLowerCase()}@t.in`, isLeader: i === 0,
          institution: "Easwari Engineering College", dietaryPref: "VEG", tshirtSize: "M",
          paymentStatus: opts.paid ? "PAID" : "UNPAID",
        })
        .returning();
      m[mem.name] = row.id;
      if (mem.ents.length) {
        await db.insert(schema.entitlements).values(mem.ents.map((e) => ({ teamMemberId: row.id, orderId, entitlementType: e })));
      }
    }
  }

  const pass = (name: string) => issuePassToken(m[name]);
  const stageOf = async (code: string) => (await db.select().from(schema.teams).where(eq(schema.teams.id, t[code])))[0].stageStatus;

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    await db.insert(schema.user).values({ id: VOLUNTEER, name: "Kavya (volunteer)", email: "kavya@t.in", role: "VOLUNTEER" });
    await makeTeam({
      code: "YRC27-201",
      paid: true,
      members: [
        { name: "Asha", ents: ["GATE_CHECKIN", "LUNCH"] },
        { name: "Ravi", ents: ["GATE_CHECKIN"] },
      ],
    });
    await makeTeam({ code: "YRC27-202", paid: false, members: [{ name: "Unpaid", ents: [] }] });
    await makeTeam({ code: "YRC27-203", paid: true, stage: "FINALIST", members: [{ name: "Fina", ents: ["GATE_CHECKIN"] }] });
  });
  afterAll(() => pool.end());

  it("rejects garbage, forged and unknown passes", async () => {
    for (const token of ["", "hello", "YRC1.abc.def", issuePassToken(randomUUID())]) {
      expect(await redeemPass({ token, mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER })).toEqual({
        ok: false, status: "INVALID_PASS", mode: "GATE_CHECKIN",
      });
    }
    const forged = issuePassToken(m.Asha, "f".repeat(64));
    expect((await redeemPass({ token: forged, mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER })).status).toBe("INVALID_PASS");
  });

  it("accepts the short code printed under the QR, and rejects wrong ones", async () => {
    const { passShortCode } = await import("@/lib/pass/issue");
    const [asha] = await db
      .select({ teamCode: schema.teams.teamCode })
      .from(schema.teamMembers)
      .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
      .where(eq(schema.teamMembers.id, m.Asha));
    const code = passShortCode(asha.teamCode, m.Asha);
    // MERCH before check-in → NOT_ENTITLED, which proves the code resolved to Asha without redeeming anything.
    for (const typed of [code, code.toLowerCase(), `  ${code} `]) {
      const r = await redeemPass({ token: typed, mode: "MERCH", volunteerUserId: VOLUNTEER });
      expect(r.status).toBe("NOT_ENTITLED");
      expect("person" in r && r.person.fullName).toBe("Asha");
    }
    for (const bad of [code.replace(/.$/, (c) => (c === "0" ? "1" : "0")), `YRC27-999-${code.slice(-8)}`, "YRC27-001"]) {
      expect((await redeemPass({ token: bad, mode: "MERCH", volunteerUserId: VOLUNTEER })).status).toBe("INVALID_PASS");
    }
  });

  it("refuses an unpaid team's pass", async () => {
    const r = await redeemPass({ token: pass("Unpaid"), mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER });
    expect(r.status).toBe("UNPAID");
    expect(r.ok).toBe(false);
  });

  it("refuses a meal before gate check-in", async () => {
    const r = await redeemPass({ token: pass("Asha"), mode: "LUNCH", volunteerUserId: VOLUNTEER });
    expect(r).toMatchObject({ ok: false, status: "NOT_ENTITLED", message: "Check in at the gate first." });
  });

  it("20 simultaneous scans of one pass redeem exactly once", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => redeemPass({ token: pass("Asha"), mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER })),
    );
    const redeemed = results.filter((r) => r.status === "REDEEMED");
    const already = results.filter((r) => r.status === "ALREADY_REDEEMED");
    expect(redeemed).toHaveLength(1);
    expect(already).toHaveLength(19);
    expect(redeemed[0]).toMatchObject({
      ok: true,
      person: { fullName: "Asha", teamCode: "YRC27-201", teamName: "Team YRC27-201", dietaryPref: "VEG", tshirtSize: "M" },
    });
    expect(already[0]).toMatchObject({ redeemedByName: "Kavya (volunteer)" });
    // Every report agrees on the one redemption time, as an ISO string.
    const times = new Set(results.map((r) => ("redeemedAt" in r ? r.redeemedAt : null)));
    expect(times.size).toBe(1);
    expect([...times][0]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it("first check-in moves the team to CHECKED_IN", async () => {
    expect(await stageOf("YRC27-201")).toBe("CHECKED_IN");
  });

  it("after check-in, a bought meal redeems once", async () => {
    const first = await redeemPass({ token: pass("Asha"), mode: "LUNCH", volunteerUserId: VOLUNTEER });
    const second = await redeemPass({ token: pass("Asha"), mode: "LUNCH", volunteerUserId: VOLUNTEER });
    expect(first.status).toBe("REDEEMED");
    expect(second.status).toBe("ALREADY_REDEEMED");
  });

  it("a meal that wasn't bought is refused", async () => {
    expect((await redeemPass({ token: pass("Ravi"), mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER })).status).toBe("REDEEMED");
    const r = await redeemPass({ token: pass("Ravi"), mode: "LUNCH", volunteerUserId: VOLUNTEER });
    expect(r).toMatchObject({ ok: false, status: "NOT_ENTITLED", message: "Didn't buy Lunch." });
  });

  it("check-in never downgrades a later stage", async () => {
    expect((await redeemPass({ token: pass("Fina"), mode: "GATE_CHECKIN", volunteerUserId: VOLUNTEER })).status).toBe("REDEEMED");
    expect(await stageOf("YRC27-203")).toBe("FINALIST");
  });

  it("records who redeemed each entitlement", async () => {
    const [row] = await db
      .select()
      .from(schema.entitlements)
      .where(eq(schema.entitlements.teamMemberId, m.Asha))
      .then((rows) => rows.filter((r) => r.entitlementType === "LUNCH"));
    expect(row.redeemedByVolunteerId).toBe(VOLUNTEER);
    expect(row.redeemedAt).toBeInstanceOf(Date);
  });

  it("counts redeemed vs issued for every mode", async () => {
    const counts = await getScanCounts();
    expect(counts.map((c) => c.mode)).toEqual(["GATE_CHECKIN", "BREAKFAST", "LUNCH", "DINNER", "MIDNIGHT_SNACK", "BOARDING", "MERCH"]);
    expect(counts.find((c) => c.mode === "GATE_CHECKIN")).toEqual({ mode: "GATE_CHECKIN", redeemed: 3, total: 3 });
    expect(counts.find((c) => c.mode === "LUNCH")).toEqual({ mode: "LUNCH", redeemed: 1, total: 1 });
    expect(counts.find((c) => c.mode === "DINNER")).toEqual({ mode: "DINNER", redeemed: 0, total: 0 });
  });
});
