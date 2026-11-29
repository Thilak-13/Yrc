import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, tracks } from "@/db/schema";

/** Links pre-listed team seats to the signed-in user by email (members added by their team lead). */
export async function claimSeatsByEmail(userId: string, email: string) {
  const alreadyIn = await db.select({ id: teamMembers.id }).from(teamMembers).where(eq(teamMembers.userId, userId)).limit(1);
  if (alreadyIn.length) return;
  await db
    .update(teamMembers)
    .set({ userId })
    .where(and(isNull(teamMembers.userId), sql`lower(${teamMembers.email}) = ${email.trim().toLowerCase()}`));
}

export async function getTeamForUser(userId: string) {
  const [membership] = await db
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(eq(teamMembers.userId, userId))
    .limit(1);
  if (!membership) return null;
  return getTeamById(membership.teamId);
}

export async function getTeamById(teamId: string) {
  const team = await db.query.teams.findFirst({
    where: eq(teams.id, teamId),
    with: {
      track: true,
      members: { orderBy: [sql`${teamMembers.isLeader} desc`, asc(teamMembers.createdAt)] },
    },
  });
  return team ?? null;
}

export type TeamWithMembers = NonNullable<Awaited<ReturnType<typeof getTeamById>>>;

/** Public facts about a team for its invite page: never personal details beyond the lead's name. */
export async function getInvite(inviteCode: string) {
  const code = inviteCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return null;
  const team = await db.query.teams.findFirst({ where: eq(teams.inviteCode, code), with: { track: true, members: true } });
  if (!team) return null;
  return {
    id: team.id,
    name: team.name,
    teamCode: team.teamCode,
    inviteCode: team.inviteCode,
    trackName: team.track.name,
    leadName: team.members.find((m) => m.isLeader)?.fullName ?? "the team lead",
    memberCount: team.members.length,
    maxTeamSize: team.track.maxTeamSize,
    paid: team.paymentStatus !== "UNPAID",
  };
}

export async function getActiveTracks() {
  return db.select().from(tracks).where(eq(tracks.isActive, true)).orderBy(asc(tracks.name));
}
