/** Role management on a disposable database (TEST_DATABASE_URL). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url; // before "@/db" is imported

describe.skipIf(!url)("people & roles (integration)", async () => {
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { eq } = await import("drizzle-orm");
  const { Pool } = await import("pg");
  const schema = await import("@/db/schema");
  const { listPeople, roleCounts, setRoleByEmail, PeopleError } = await import("./people");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  const roleOf = async (id: string) => (await db.select().from(schema.user).where(eq(schema.user.id, id)))[0].role;
  const sessionsOf = async (id: string) => db.select().from(schema.session).where(eq(schema.session.userId, id));
  const addSession = (userId: string) =>
    db.insert(schema.session).values({ id: `s_${userId}_${Math.random()}`, token: `t_${Math.random()}`, userId, expiresAt: new Date(Date.now() + 86_400_000) });

  beforeAll(async () => {
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    await migrate(db, { migrationsFolder: "./drizzle" });
    await db.insert(schema.user).values([
      { id: "admin1", name: "Admin One", email: "admin1@yrc.in", role: "ADMIN" },
      { id: "vol", name: "Vasu", email: "Vasu@College.in" },
      { id: "judge", name: "Janaki", email: "janaki@college.in", role: "JUDGE" },
    ]);
  });
  afterAll(() => pool.end());

  it("promotes a participant by email (case-insensitive) without signing them out", async () => {
    await addSession("vol");
    const r = await setRoleByEmail("admin1", "  vasu@college.IN ", "VOLUNTEER");
    expect(r).toMatchObject({ changed: true, signedOut: false, role: "VOLUNTEER" });
    expect(await roleOf("vol")).toBe("VOLUNTEER");
    expect(await sessionsOf("vol")).toHaveLength(1);
  });

  it("moving someone off a staff role signs them out", async () => {
    await addSession("judge");
    await addSession("judge");
    const r = await setRoleByEmail("admin1", "janaki@college.in", "PARTICIPANT");
    expect(r).toMatchObject({ changed: true, signedOut: true });
    expect(await roleOf("judge")).toBe("PARTICIPANT");
    expect(await sessionsOf("judge")).toHaveLength(0);
  });

  it("reports no change when the role is already set", async () => {
    expect(await setRoleByEmail("admin1", "vasu@college.in", "VOLUNTEER")).toMatchObject({ changed: false });
  });

  it("refuses unknown emails, self-changes and removing the last admin", async () => {
    await expect(setRoleByEmail("admin1", "nobody@college.in", "VOLUNTEER")).rejects.toThrow(/sign in once/);
    await expect(setRoleByEmail("admin1", "admin1@yrc.in", "PARTICIPANT")).rejects.toThrow(/own role/);
    // A second admin can't demote the only *other* admin if that would leave none: make vol an admin, then try.
    await setRoleByEmail("admin1", "vasu@college.in", "ADMIN");
    await setRoleByEmail("vol", "admin1@yrc.in", "PARTICIPANT"); // two admins → allowed, leaves vol
    await expect(setRoleByEmail("judge", "vasu@college.in", "PARTICIPANT")).rejects.toThrow(/only admin/);
    await expect(setRoleByEmail("admin1", "vasu@college.in", "PARTICIPANT")).rejects.toBeInstanceOf(PeopleError);
  });

  it("lists staff first and counts every role", async () => {
    const people = await listPeople();
    expect(people[0].role).toBe("ADMIN");
    expect((await listPeople("JANAKI")).map((p) => p.email)).toEqual(["janaki@college.in"]);
    expect(await listPeople("%")).toHaveLength(0); // wildcards are matched literally
    expect(await roleCounts()).toEqual({ PARTICIPANT: 2, MENTOR: 0, JUDGE: 0, VOLUNTEER: 0, ADMIN: 1 });
  });
});
