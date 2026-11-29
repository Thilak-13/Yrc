/**
 * Admin stats against a hand-built dataset on a disposable database (TEST_DATABASE_URL).
 * Every expected number below is worked out by hand from the inserts — the organisers order
 * food and T-shirts from these figures, so they must be exact.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported

describe.skipIf(!url)("admin stats (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const stats = await import("./stats");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const NOW = new Date("2027-01-29T04:00:00Z");

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);

    const track = async (slug: string) => (await db.select().from(schema.tracks).where(eq(schema.tracks.slug, slug)))[0];
    const addon = async (slug: string) => (await db.select().from(schema.addons).where(eq(schema.addons.slug, slug)))[0];
    const health = await track("health-humanitarian");
    const open = await track("open-innovation");
    const tee = await addon("event-tshirt");
    const lunch = await addon("lunch-day1");
    const dinner = await addon("dinner-day1");
    const kit = await addon("hardware-kit");
    await db.update(schema.addons).set({ stockRemaining: 196 }).where(eq(schema.addons.id, tee.id));
    const [hht01] = await db.select().from(schema.problemStatements).where(eq(schema.problemStatements.code, "HHT-01"));
    await db.update(schema.problemStatements).set({ lockedCount: 1 }).where(eq(schema.problemStatements.id, hht01.id));

    await db.insert(schema.user).values([
      { id: "u_a", name: "A1", email: "a1@x.in" },
      { id: "u_b", name: "B1", email: "b1@x.in" },
      { id: "u_c", name: "C1", email: "c1@x.in" },
      { id: "u_vol", name: "Volunteer Vani", email: "vol@x.in", role: "VOLUNTEER" },
    ]);

    const [teamA] = await db
      .insert(schema.teams)
      .values({
        teamCode: "YRC27-001", name: "Alpha Aid", trackId: health.id, leaderId: "u_a", inviteCode: "AAAAAAAA",
        paymentStatus: "PAID", stageStatus: "CHECKED_IN", problemStatementId: hht01.id, abstractText: "x", abstractLockedAt: NOW,
      })
      .returning();
    const [teamB] = await db
      .insert(schema.teams)
      .values({ teamCode: "YRC27-002", name: "Beta 50% Build", trackId: open.id, leaderId: "u_b", inviteCode: "BBBBBBBB", paymentStatus: "PAID" })
      .returning();
    const [teamC] = await db
      .insert(schema.teams)
      .values({ teamCode: "YRC27-003", name: "Gamma", trackId: open.id, leaderId: "u_c", inviteCode: "CCCCCCCC" })
      .returning();

    const m = await db
      .insert(schema.teamMembers)
      .values([
        { teamId: teamA.id, userId: "u_a", isLeader: true, fullName: "A1 Lead", email: "a1@x.in", phone: "9876543210", institution: "EEC", dietaryPref: "VEG", tshirtSize: "M", paymentStatus: "PAID" },
        { teamId: teamA.id, fullName: "A2 Member", email: "a2@x.in", institution: "EEC", dietaryPref: "NON_VEG", tshirtSize: "L", paymentStatus: "PAID" },
        { teamId: teamA.id, fullName: "A3 Member", email: "a3@x.in", institution: "EEC", dietaryPref: "JAIN", tshirtSize: "XL", paymentStatus: "PAID" },
        { teamId: teamB.id, userId: "u_b", isLeader: true, fullName: "B1 Lead", email: "b1@x.in", institution: "SRM", dietaryPref: "VEG", tshirtSize: "S", paymentStatus: "PAID" },
        { teamId: teamB.id, fullName: "B2 Member", email: "b2@x.in", institution: "SRM", dietaryPref: null, tshirtSize: "M", paymentStatus: "PAID" },
        { teamId: teamC.id, userId: "u_c", isLeader: true, fullName: "C1 Lead", email: "c1@x.in", institution: "IIT", dietaryPref: "NON_VEG", tshirtSize: "L" },
      ])
      .returning();
    const [a1, a2, a3, b1, b2, c1] = m;

    // Team A: ₹1,000 base + 2 T-shirts (₹798) + 3 lunches (₹360) = ₹2,158 → GST ₹388.44 → ₹2,546.44
    const [orderA] = await db
      .insert(schema.orders)
      .values({ teamId: teamA.id, payerUserId: "u_a", subtotalPaise: 215_800, gstPaise: 38_844, totalPaise: 254_644, status: "PAID", razorpayOrderId: "o_a", razorpayPaymentId: "p_a", paidAt: NOW })
      .returning();
    // Team B: 2 × ₹300 + T-shirt ₹399 + dinner ₹120 + kit ₹500 = ₹1,619 → GST ₹291.42 → ₹1,910.42
    const [orderB] = await db
      .insert(schema.orders)
      .values({ teamId: teamB.id, payerUserId: "u_b", subtotalPaise: 161_900, gstPaise: 29_142, totalPaise: 191_042, status: "PAID", razorpayOrderId: "o_b", razorpayPaymentId: "p_b", paidAt: NOW })
      .returning();
    // Team C: unpaid checkout still holding one T-shirt
    const [orderC] = await db
      .insert(schema.orders)
      .values({ teamId: teamC.id, payerUserId: "u_c", subtotalPaise: 69_900, gstPaise: 12_582, totalPaise: 82_482, razorpayOrderId: "o_c" })
      .returning();
    // …and an old failed attempt that must not count anywhere
    await db.insert(schema.orders).values({ teamId: teamC.id, payerUserId: "u_c", subtotalPaise: 30_000, gstPaise: 5_400, totalPaise: 35_400, status: "FAILED", razorpayOrderId: "o_c_old" });

    const line = (orderId: string, addonId: string | null, qty: number, unit: number, memberId: string | null = null) => ({
      orderId, itemType: addonId ? ("ADDON" as const) : ("BASE_REGISTRATION" as const), addonId, teamMemberId: memberId,
      description: "line", quantity: qty, unitPricePaise: unit, lineTotalPaise: qty * unit,
    });
    await db.insert(schema.orderItems).values([
      line(orderA.id, null, 1, 100_000),
      line(orderA.id, tee.id, 1, 39_900, a1.id),
      line(orderA.id, tee.id, 1, 39_900, a3.id),
      line(orderA.id, lunch.id, 1, 12_000, a1.id),
      line(orderA.id, lunch.id, 1, 12_000, a2.id),
      line(orderA.id, lunch.id, 1, 12_000, a3.id),
      line(orderB.id, null, 2, 30_000),
      line(orderB.id, tee.id, 1, 39_900, b2.id),
      line(orderB.id, dinner.id, 1, 12_000, b2.id),
      line(orderB.id, kit.id, 1, 50_000),
      line(orderC.id, null, 1, 30_000),
      line(orderC.id, tee.id, 1, 39_900, c1.id),
    ]);

    const ent = (memberId: string, type: (typeof schema.entitlementTypeEnum.enumValues)[number], redeemed = false) => ({
      teamMemberId: memberId, entitlementType: type, redeemedAt: redeemed ? NOW : null, redeemedByVolunteerId: redeemed ? "u_vol" : null,
    });
    await db.insert(schema.entitlements).values([
      ent(a1.id, "GATE_CHECKIN", true), ent(a2.id, "GATE_CHECKIN", true), ent(a3.id, "GATE_CHECKIN"),
      ent(b1.id, "GATE_CHECKIN", true), ent(b2.id, "GATE_CHECKIN"),
      ent(a1.id, "LUNCH", true), ent(a2.id, "LUNCH"), ent(a3.id, "LUNCH"),
      ent(b2.id, "DINNER"),
      ent(a1.id, "MERCH"), ent(a3.id, "MERCH", true), ent(b2.id, "MERCH"),
    ]);
  });

  afterAll(() => pool.end());

  it("overview", async () => {
    expect(await stats.getOverview()).toEqual({
      teamsTotal: 3,
      teamsPaid: 2,
      teamsPartial: 0,
      teamsUnpaid: 1,
      participantsPaid: 5,
      membersRegistered: 6,
      ordersPaid: 2,
      revenueSubtotalPaise: 377_700,
      revenueGstPaise: 67_986,
      revenueTotalPaise: 445_686,
      abstractsLocked: 1,
      checkedIn: 3,
    });
  });

  it("registrations per track", async () => {
    expect(await stats.getTrackStats()).toEqual([
      { slug: "health-humanitarian", name: "Health & Humanitarian Tech", teams: 1, paidTeams: 1, participantsPaid: 3, revenueTotalPaise: 254_644 },
      { slug: "open-innovation", name: "Open Innovation", teams: 2, paidTeams: 1, participantsPaid: 2, revenueTotalPaise: 191_042 },
    ]);
  });

  it("entitlements sold vs redeemed, every kind present", async () => {
    expect(await stats.getEntitlementStats()).toEqual([
      { kind: "GATE_CHECKIN", sold: 5, redeemed: 3 },
      { kind: "BREAKFAST", sold: 0, redeemed: 0 },
      { kind: "LUNCH", sold: 3, redeemed: 1 },
      { kind: "DINNER", sold: 1, redeemed: 0 },
      { kind: "MIDNIGHT_SNACK", sold: 0, redeemed: 0 },
      { kind: "BOARDING", sold: 0, redeemed: 0 },
      { kind: "MERCH", sold: 3, redeemed: 1 },
    ]);
  });

  it("add-on sales, live reservations and stock", async () => {
    const by = Object.fromEntries((await stats.getAddonStats()).map((a) => [a.slug, a]));
    expect(Object.keys(by)).toHaveLength(7);
    expect(by["event-tshirt"]).toMatchObject({ sold: 3, reserved: 1, stockRemaining: 196 });
    expect(by["lunch-day1"]).toMatchObject({ sold: 3, reserved: 0, stockRemaining: null });
    expect(by["dinner-day1"]).toMatchObject({ sold: 1, reserved: 0 });
    expect(by["hardware-kit"]).toMatchObject({ sold: 1, reserved: 0, stockRemaining: 20 });
    expect(by["breakfast-day2"]).toMatchObject({ sold: 0, reserved: 0 });
  });

  it("catering: paid participants and meals by dietary preference", async () => {
    const c = await stats.getCatering();
    expect(c.participants).toEqual({ VEG: 2, NON_VEG: 1, JAIN: 1, UNSPECIFIED: 1, total: 5 });
    expect(c.meals).toEqual([
      { meal: "LUNCH", VEG: 1, NON_VEG: 1, JAIN: 1, UNSPECIFIED: 0, total: 3, redeemed: 1 },
      { meal: "DINNER", VEG: 0, NON_VEG: 0, JAIN: 0, UNSPECIFIED: 1, total: 1, redeemed: 0 },
      { meal: "MIDNIGHT_SNACK", VEG: 0, NON_VEG: 0, JAIN: 0, UNSPECIFIED: 0, total: 0, redeemed: 0 },
      { meal: "BREAKFAST", VEG: 0, NON_VEG: 0, JAIN: 0, UNSPECIFIED: 0, total: 0, redeemed: 0 },
    ]);
  });

  it("T-shirt sizes for people who bought the T-shirt, in size order", async () => {
    expect(await stats.getTshirtSizes()).toEqual([
      { size: "M", count: 2, collected: 0 },
      { size: "XL", count: 1, collected: 1 },
    ]);
  });

  it("problem statement fill", async () => {
    const p = await stats.getProblemStats();
    expect(p).toHaveLength(6);
    expect(p[0]).toEqual({ code: "HHT-01", title: "Smart blood-donor matching & camp logistics", trackName: "Health & Humanitarian Tech", lockedCount: 1, maxTeams: 10, teamsChosen: 1, isActive: true });
    expect(p.find((x) => x.code === "OI-03")).toMatchObject({ lockedCount: 0, maxTeams: null, teamsChosen: 0 });
  });

  describe("team list", () => {
    it("lists every team with leader, counts and paid total", async () => {
      const r = await stats.listTeams();
      expect(r).toMatchObject({ total: 3, page: 1, pageCount: 1 });
      expect(r.rows.map((t) => t.teamCode)).toEqual(["YRC27-001", "YRC27-002", "YRC27-003"]);
      expect(r.rows[0]).toMatchObject({
        name: "Alpha Aid", trackName: "Health & Humanitarian Tech", leaderName: "A1 Lead", leaderEmail: "a1@x.in", leaderPhone: "9876543210",
        institution: "EEC", memberCount: 3, paymentStatus: "PAID", stageStatus: "CHECKED_IN", problemCode: "HHT-01", abstractLocked: true,
        paidTotalPaise: 254_644, checkedIn: 2,
      });
      expect(r.rows[2]).toMatchObject({ paidTotalPaise: 0, paymentStatus: "UNPAID", abstractLocked: false, problemCode: null });
    });

    it("searches by team name, code and member email or name, case-insensitively", async () => {
      const codes = async (q: string) => (await stats.listTeams({ q })).rows.map((t) => t.teamCode);
      expect(await codes("alpha")).toEqual(["YRC27-001"]);
      expect(await codes("yrc27-003")).toEqual(["YRC27-003"]);
      expect(await codes("B2@X.IN")).toEqual(["YRC27-002"]);
      expect(await codes("a3 member")).toEqual(["YRC27-001"]);
      expect(await codes("nobody")).toEqual([]);
    });

    it("treats LIKE wildcards in the search as literal text", async () => {
      expect((await stats.listTeams({ q: "50%" })).rows.map((t) => t.teamCode)).toEqual(["YRC27-002"]);
      expect((await stats.listTeams({ q: "%" })).rows.map((t) => t.teamCode)).toEqual(["YRC27-002"]);
      expect((await stats.listTeams({ q: "_" })).total).toBe(0);
    });

    it("filters by payment status and stage", async () => {
      expect((await stats.listTeams({ payment: "UNPAID" })).rows.map((t) => t.teamCode)).toEqual(["YRC27-003"]);
      expect((await stats.listTeams({ payment: "PAID" })).total).toBe(2);
      expect((await stats.listTeams({ stage: "CHECKED_IN" })).rows.map((t) => t.teamCode)).toEqual(["YRC27-001"]);
      expect((await stats.listTeams({ payment: "PAID", stage: "REGISTERED" })).rows.map((t) => t.teamCode)).toEqual(["YRC27-002"]);
      // unknown filter values are ignored rather than injected
      expect((await stats.listTeams({ payment: "x' or 1=1 --" as never })).total).toBe(3);
    });

    it("paginates and clamps out-of-range pages", async () => {
      const p2 = await stats.listTeams({ pageSize: 2, page: 2 });
      expect(p2).toMatchObject({ total: 3, page: 2, pageCount: 2 });
      expect(p2.rows.map((t) => t.teamCode)).toEqual(["YRC27-003"]);
      expect((await stats.listTeams({ pageSize: 2, page: 99 })).page).toBe(2);
      expect((await stats.listTeams({ pageSize: 2, page: -3 })).page).toBe(1);
    });
  });

  it("participant export: one row per person with check-in and entitlements", async () => {
    const rows = await stats.exportParticipants();
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ teamCode: "YRC27-001", isLeader: true, fullName: "A1 Lead", signedIn: true, checkedIn: true, entitlements: "GATE_CHECKIN LUNCH MERCH" });
    expect(rows.find((r) => r.fullName === "B2 Member")).toMatchObject({ dietaryPref: null, checkedIn: false, signedIn: false, entitlements: "GATE_CHECKIN DINNER MERCH" });
    expect(rows.find((r) => r.fullName === "C1 Lead")).toMatchObject({ paymentStatus: "UNPAID", entitlements: "" });
    expect((await stats.exportTeams()).map((t) => t.teamCode)).toEqual(["YRC27-001", "YRC27-002", "YRC27-003"]);
  });
});
