import { asc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, user } from "@/db/schema";
import { USER_ROLES, type UserRole } from "@/db/schema/auth";
import { auth } from "@/lib/auth";

export class PeopleError extends Error {}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Everyone who has signed in, staff first, with their team code if they're on a team. */
export async function listPeople(query = "", limit = 100) {
  const term = query.trim();
  const like = `%${escapeLike(term)}%`;
  const where = term ? or(ilike(user.email, like), ilike(user.name, like), ilike(teamMembers.fullName, like)) : undefined;
  return db
    .select({
      id: user.id,
      // Sign-in by emailed code doesn't ask for a name, so fall back to the name on their team.
      name: sql<string>`coalesce(nullif(${user.name}, ''), ${teamMembers.fullName}, '')`,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      teamCode: teams.teamCode,
    })
    .from(user)
    .leftJoin(teamMembers, eq(teamMembers.userId, user.id))
    .leftJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(where)
    .orderBy(
      sql`case ${user.role} when 'ADMIN' then 0 when 'JUDGE' then 1 when 'MENTOR' then 2 when 'VOLUNTEER' then 3 else 4 end`,
      asc(user.email),
    )
    .limit(limit);
}

export async function roleCounts(): Promise<Record<UserRole, number>> {
  const rows = await db.select({ role: user.role, n: sql<number>`count(*)::int` }).from(user).groupBy(user.role);
  const counts = Object.fromEntries(USER_ROLES.map((r) => [r, 0])) as Record<UserRole, number>;
  for (const r of rows) counts[r.role] = r.n;
  return counts;
}

export type RoleChange = { changed: boolean; signedOut: boolean; email: string; role: UserRole };

/**
 * Sets someone's role by email. The person must have signed in at least once (that creates
 * their account). Goes through Better Auth's internal adapter so sessions cached in Valkey pick
 * up the new role; anyone moved off a staff role is signed out so lost access applies at once.
 */
export async function setRoleByEmail(actorUserId: string, emailInput: string, role: UserRole): Promise<RoleChange> {
  if (!USER_ROLES.includes(role)) throw new PeopleError("Unknown role.");
  const email = emailInput.trim().toLowerCase();
  const [target] = await db.select().from(user).where(sql`lower(${user.email}) = ${email}`);
  if (!target) {
    throw new PeopleError(`No account for ${email} yet. Ask them to sign in once on the hackathon site, then set their role here.`);
  }
  if (target.id === actorUserId) throw new PeopleError("You can't change your own role. Ask another admin.");
  if (target.role === role) return { changed: false, signedOut: false, email, role };

  if (target.role === "ADMIN") {
    const [{ admins }] = await db.select({ admins: sql<number>`count(*)::int` }).from(user).where(eq(user.role, "ADMIN"));
    if (admins <= 1) throw new PeopleError("That's the only admin. Make someone else an admin first.");
  }

  const ctx = await auth.$context;
  await ctx.internalAdapter.updateUser(target.id, { role, updatedAt: new Date() });
  // Moving someone up from Participant only adds access. Any other change may remove access
  // (e.g. Volunteer → Judge loses the scanner), so end their sessions to apply it immediately.
  const signedOut = target.role !== "PARTICIPANT";
  if (signedOut) await ctx.internalAdapter.deleteUserSessions(target.id);
  return { changed: true, signedOut, email, role };
}
