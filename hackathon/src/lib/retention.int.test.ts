import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { seed } from "@/db/seed";

const fixtures = vi.hoisted(() => ({ database: null as unknown, remove: vi.fn() }));
vi.mock("@/db", () => ({ get db() { return fixtures.database; } }));
vi.mock("@/lib/storage", () => ({ deleteObjectStrict: fixtures.remove }));
vi.mock("@/lib/valkey", () => ({ getValkey: () => null }));
import { purgeExpiredEventData } from "./retention";

describe.skipIf(!process.env.TEST_DATABASE_URL)("30-day retention", () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const database = drizzle(pool, { schema });
  let endsAt: Date;
  beforeAll(async () => {
    fixtures.database = database;
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(database, { migrationsFolder: "./drizzle" });
    await seed(database);
    const [event] = await database.select().from(schema.eventSettings);
    endsAt = event.endsAt;
    await database.insert(schema.user).values([{ id: "retention-lead", name: "Private Name", email: "private@example.test" }, { id: "retention-admin", name: "Organiser", email: "admin@example.test", role: "ADMIN" }]);
    const [track] = await database.select().from(schema.tracks);
    const [team] = await database.insert(schema.teams).values({ teamCode: "YRC27-900", name: "Private Team", trackId: track.id, leaderId: "retention-lead", inviteCode: "RETENTION", abstractText: "Personal details" }).returning();
    await database.insert(schema.teamMembers).values({ teamId: team.id, fullName: "Private Name", email: "private@example.test", phone: "9876543210", dietaryPref: "VEG" });
    await database.insert(schema.orders).values({ teamId: team.id, payerUserId: "retention-lead", subtotalPaise: 10000, gstPaise: 0, totalPaise: 10000, invoicePdfKey: "invoices/private.pdf" });
    await database.insert(schema.session).values({ id: "retention-session", token: "retention-token", userId: "retention-lead", expiresAt: new Date(endsAt.getTime() + 40 * 86_400_000) });
  });
  afterAll(() => pool.end());
  it("does nothing before the full 30 days have elapsed", async () => {
    expect(await purgeExpiredEventData(new Date(endsAt.getTime() + 30 * 86_400_000 - 1))).toEqual({ purged: false });
    const [member] = await database.select().from(schema.teamMembers);
    expect(member.phone).toBe("9876543210");
  });
  it("keeps references and personal data intact when object removal fails so the job can retry", async () => {
    fixtures.remove.mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(purgeExpiredEventData(new Date(endsAt.getTime() + 30 * 86_400_000))).rejects.toThrow("storage unavailable");
    const [member] = await database.select().from(schema.teamMembers);
    expect(member.phone).toBe("9876543210");
    const [order] = await database.select().from(schema.orders);
    expect(order.invoicePdfKey).toBe("invoices/private.pdf");
  });
  it("anonymises participants while retaining aggregate records and organiser access", async () => {
    expect(await purgeExpiredEventData(new Date(endsAt.getTime() + 30 * 86_400_000))).toMatchObject({ purged: true, participants: 1 });
    const [member] = await database.select().from(schema.teamMembers);
    expect(member).toMatchObject({ fullName: "Participant", phone: null, dietaryPref: null });
    expect(member.email).toMatch(/@deleted.invalid$/);
    const [admin] = await database.select().from(schema.user).where(eq(schema.user.id, "retention-admin"));
    expect(admin.email).toBe("admin@example.test");
    const [team] = await database.select().from(schema.teams);
    expect(team).toMatchObject({ name: "YRC27-900", abstractText: null, showcaseConsent: false });
    expect(await database.select().from(schema.session)).toHaveLength(0);
    const [participant] = await database.select().from(schema.user).where(eq(schema.user.id, "retention-lead"));
    expect(participant.email).toMatch(/@deleted.invalid$/);
    const [order] = await database.select().from(schema.orders);
    expect(order).toMatchObject({ totalPaise: 10000, invoicePdfKey: null });
  });
  it("can safely run again", async () => {
    expect(await purgeExpiredEventData(new Date(endsAt.getTime() + 31 * 86_400_000))).toMatchObject({ purged: true });
    expect(await database.select().from(schema.teamMembers)).toHaveLength(1);
  });
});
