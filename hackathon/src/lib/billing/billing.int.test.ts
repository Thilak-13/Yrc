/** Money-path integration tests on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // must happen before "@/db" is imported

describe.skipIf(!url)("checkout & fulfilment (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { and, eq, sql } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const billing = await import("./checkout");
  const { processRazorpayEvent } = await import("./process-event");
  const { renderInvoicePdf } = await import("./invoice-pdf");
  const { getInvoiceData } = await import("./invoice-data");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const ids: Record<string, string> = {};

  async function makeTeam(code: string, leaderId: string, memberNames: string[]) {
    await db.insert(schema.user).values({ id: leaderId, name: leaderId, email: `${leaderId}@t.in` });
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "open-innovation"));
    const [team] = await db
      .insert(schema.teams)
      .values({ teamCode: code, name: code, trackId: track.id, leaderId, inviteCode: code.replace("-", "").slice(-8).padStart(8, "X") })
      .returning();
    const members = await db
      .insert(schema.teamMembers)
      .values(
        memberNames.map((n, i) => ({
          teamId: team.id, fullName: n, email: `${n.toLowerCase()}.${code.toLowerCase()}@t.in`, isLeader: i === 0, userId: i === 0 ? leaderId : null,
        })),
      )
      .returning();
    return { team, members };
  }
  const addonId = async (slug: string) => (await db.select().from(schema.addons).where(eq(schema.addons.slug, slug)))[0].id;
  const stockOf = async (slug: string) => (await db.select().from(schema.addons).where(eq(schema.addons.slug, slug)))[0].stockRemaining;

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    await db.update(schema.addons).set({ stockRemaining: 2 }).where(eq(schema.addons.slug, "event-tshirt"));
    ids.tee = await addonId("event-tshirt");
    ids.lunch = await addonId("lunch-day1");
    ids.kit = await addonId("hardware-kit");
  });
  afterAll(() => pool.end());

  let teamA: Awaited<ReturnType<typeof makeTeam>>;

  it("creates a CREATED order priced entirely on the server and reserves stock", async () => {
    teamA = await makeTeam("YRC27-101", "lead_a", ["Asha", "Ravi", "Meena"]);
    const [a, r, m] = teamA.members;
    const started = await billing.startCheckout("lead_a", [
      { addonId: ids.tee, teamMemberId: a.id, qty: 1 },
      { addonId: ids.tee, teamMemberId: r.id, qty: 1 },
      { addonId: ids.lunch, teamMemberId: a.id, qty: 1 },
      { addonId: ids.lunch, teamMemberId: r.id, qty: 1 },
      { addonId: ids.lunch, teamMemberId: m.id, qty: 1 },
    ]);
    // 3 × ₹300 + 2 × ₹399 + 3 × ₹120 = ₹2,058 → GST 18% = ₹370.44 → ₹2,428.44
    expect(started.quote.subtotalPaise).toBe(205_800);
    expect(started.amountPaise).toBe(242_844);
    expect(started.mode).toBe("simulated");
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, started.orderId));
    expect(order).toMatchObject({ status: "CREATED", totalPaise: 242_844, razorpayOrderId: started.razorpayOrderId });
    expect(await stockOf("event-tshirt")).toBe(0);
    ids.orderA1 = started.orderId;
  });

  it("re-checkout cancels the previous order and returns its stock first", async () => {
    const [a] = teamA.members;
    const started = await billing.startCheckout("lead_a", [{ addonId: ids.tee, teamMemberId: a.id, qty: 1 }]);
    const [old] = await db.select().from(schema.orders).where(eq(schema.orders.id, ids.orderA1));
    expect(old.status).toBe("FAILED");
    expect(await stockOf("event-tshirt")).toBe(1);
    ids.orderA2 = started.orderId;
  });

  it("rejects an oversold cart and leaves the pending order untouched", async () => {
    const [a, r, m] = teamA.members;
    await expect(
      billing.startCheckout("lead_a", [a, r, m].map((x) => ({ addonId: ids.tee, teamMemberId: x.id, qty: 1 }))),
    ).rejects.toThrow(/sold out/);
    const [pending] = await db.select().from(schema.orders).where(eq(schema.orders.id, ids.orderA2));
    expect(pending.status).toBe("CREATED");
    expect(await stockOf("event-tshirt")).toBe(1);
  });

  it("refuses checkout from someone who is not the team lead", async () => {
    await db.insert(schema.user).values({ id: "stranger", name: "s", email: "s@t.in" });
    await expect(billing.startCheckout("stranger", [])).rejects.toThrow(/team lead/);
  });

  it("fulfils exactly once: PAID, receipt number, entitlements; repeats are no-ops", async () => {
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, ids.orderA2));
    const first = await billing.fulfilOrder({ razorpayOrderId: order.razorpayOrderId!, razorpayPaymentId: "pay_A" });
    const again = await billing.fulfilOrder({ razorpayOrderId: order.razorpayOrderId!, razorpayPaymentId: "pay_A" });
    expect(first.status).toBe("fulfilled");
    expect(again.status).toBe("already_paid");

    const [paid] = await db.select().from(schema.orders).where(eq(schema.orders.id, ids.orderA2));
    expect(paid.status).toBe("PAID");
    expect(paid.invoiceNumber).toMatch(/^YRC27-RCPT-\d{5}$/);
    const [team] = await db.select().from(schema.teams).where(eq(schema.teams.id, teamA.team.id));
    expect(team.paymentStatus).toBe("PAID");

    const ents = await db
      .select({ type: schema.entitlements.entitlementType })
      .from(schema.entitlements)
      .innerJoin(schema.teamMembers, eq(schema.teamMembers.id, schema.entitlements.teamMemberId))
      .where(eq(schema.teamMembers.teamId, teamA.team.id));
    expect(ents.filter((e) => e.type === "GATE_CHECKIN")).toHaveLength(3);
    expect(ents.filter((e) => e.type === "MERCH")).toHaveLength(1);
    expect(ents).toHaveLength(4);
  });

  it("blocks a second checkout once the team has paid", async () => {
    await expect(billing.startCheckout("lead_a", [])).rejects.toThrow(/already paid/);
  });

  it("renders a PDF receipt for the paid order", async () => {
    const data = await getInvoiceData(ids.orderA2);
    const pdf = await renderInvoicePdf(data!);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });

  it("handles webhook events: payment.failed cancels, a late payment.captured is still honoured", async () => {
    const teamB = await makeTeam("YRC27-102", "lead_b", ["Bala"]);
    const started = await billing.startCheckout("lead_b", [{ addonId: ids.tee, teamMemberId: teamB.members[0].id, qty: 1 }]);
    expect(await stockOf("event-tshirt")).toBe(0);

    expect(await processRazorpayEvent({ event: "payment.failed", razorpayOrderId: started.razorpayOrderId })).toBe("failed");
    expect((await db.select().from(schema.orders).where(eq(schema.orders.id, started.orderId)))[0].status).toBe("FAILED");
    expect(await stockOf("event-tshirt")).toBe(1);

    expect(
      await processRazorpayEvent({ event: "payment.captured", razorpayOrderId: started.razorpayOrderId, razorpayPaymentId: "pay_B" }),
    ).toBe("fulfilled");
    expect((await db.select().from(schema.orders).where(eq(schema.orders.id, started.orderId)))[0].status).toBe("PAID");
    expect(await stockOf("event-tshirt")).toBe(0); // re-taken, never negative
    expect(await processRazorpayEvent({ event: "payment.captured", razorpayOrderId: "order_nope", razorpayPaymentId: "x" })).toBe("unknown_order");
  });

  it("sweeps abandoned checkouts older than 30 minutes", async () => {
    const teamC = await makeTeam("YRC27-103", "lead_c", ["Chitra", "Dev"]);
    const fresh = await billing.startCheckout("lead_c", [{ addonId: ids.kit, qty: 2 }]);
    const kitBefore = await stockOf("hardware-kit");
    await db.update(schema.orders).set({ createdAt: sql`now() - interval '31 minutes'` }).where(eq(schema.orders.id, fresh.orderId));
    expect(await billing.releaseStaleOrders(30)).toBe(1);
    expect(await stockOf("hardware-kit")).toBe(kitBefore! + 2);
    const open = await db.select().from(schema.orders).where(and(eq(schema.orders.teamId, teamC.team.id), eq(schema.orders.status, "CREATED")));
    expect(open).toHaveLength(0);
  });
});
