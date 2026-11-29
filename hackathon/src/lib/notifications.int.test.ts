/** Who gets which email, on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("notifications (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { seed } = await import("@/db/seed");
  const { sendTeamConfirmed, sendTeamInvites } = await import("./notifications");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const ids: Record<string, string> = {};

  /** Recipients of dev-console emails sent while `fn` runs (no SMTP in tests). */
  async function recipients(fn: () => Promise<void>) {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    await fn();
    const to = spy.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("[dev-mailer] email to ")).map((l) => l.split(" ")[3].replace(/:$/, ""));
    spy.mockRestore();
    return to.sort();
  }

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await seed(db);
    const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
    await db.insert(schema.user).values([
      { id: "u_lead", name: "Arun", email: "arun@t.in" },
      { id: "u_bala", name: "Bala", email: "bala@t.in" },
    ]);
    const [team] = await db
      .insert(schema.teams)
      .values({ teamCode: "YRC27-201", name: "<b>Hax</b>", trackId: track.id, leaderId: "u_lead", inviteCode: "INVITE22" })
      .returning();
    ids.team = team.id;
    const ms = await db
      .insert(schema.teamMembers)
      .values([
        { teamId: team.id, fullName: "Arun", email: "arun@t.in", isLeader: true, userId: "u_lead" },
        { teamId: team.id, fullName: "Asha", email: "asha@t.in" }, // listed, hasn't signed in
        { teamId: team.id, fullName: "Bala", email: "bala@t.in", userId: "u_bala" }, // already signed in
      ])
      .returning();
    for (const m of ms) ids[m.fullName] = m.id;
    const [order] = await db
      .insert(schema.orders)
      .values({ teamId: team.id, payerUserId: "u_lead", subtotalPaise: 100, gstPaise: 0, totalPaise: 100 })
      .returning();
    ids.order = order.id;
  });
  afterAll(() => pool.end());

  it("invites only listed teammates who haven't signed in (never the lead)", async () => {
    expect(await recipients(() => sendTeamInvites(ids.team, [ids.Arun, ids.Asha, ids.Bala]))).toEqual(["asha@t.in"]);
  });

  it("sends no confirmation until the order is paid", async () => {
    expect(await recipients(() => sendTeamConfirmed(ids.order))).toEqual([]);
  });

  it("once paid, confirms registration to every member except the lead (who gets the receipt)", async () => {
    await db
      .update(schema.orders)
      .set({ status: "PAID", razorpayPaymentId: "pay_x", paidAt: new Date() })
      .where(eq(schema.orders.id, ids.order));
    expect(await recipients(() => sendTeamConfirmed(ids.order))).toEqual(["asha@t.in", "bala@t.in"]);
  });
});
