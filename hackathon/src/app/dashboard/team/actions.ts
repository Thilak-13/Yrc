"use server";

import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { teamCodeSeq, teamMembers, teams, tracks } from "@/db/schema";
import { auth } from "@/lib/auth";
import { cancelOpenOrders } from "@/lib/billing/stock";
import { violatedConstraint } from "@/lib/db-errors";
import { formatISTDate } from "@/lib/event-format";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { notifySafely, queueTeamInvites } from "@/lib/notifications";
import { formatTeamCode, generateInviteCode } from "@/lib/teams/codes";
import {
  fieldErrorsOf,
  joinTeamSchema,
  myDetailsSchema,
  teamFormSchema,
  type ActionResult,
  type JoinTeamInput,
  type MyDetailsInput,
  type TeamFormInput,
} from "@/lib/teams/validation";

async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

/**
 * Sign-in by emailed code never asks for a name, so the header and admin lists would show an
 * email address. Keep the account name in step with the name on the team registration.
 * Best-effort, via Better Auth so cached sessions pick it up.
 */
async function rememberName(userId: string, fullName: string) {
  try {
    const ctx = await auth.$context;
    await ctx.internalAdapter.updateUser(userId, { name: fullName.trim() });
  } catch (e) {
    console.error("[teams] couldn't update account name:", (e as Error).message);
  }
}

async function ensureRegistrationOpen(): Promise<string | null> {
  const settings = await getEventSettings();
  const state = registrationState(settings);
  if (state === "NOT_YET_OPEN") return `Registration hasn't opened yet. It opens on ${formatISTDate(settings.registrationOpensAt)}.`;
  if (state === "CLOSED") return "Registration has closed.";
  return null;
}

const ALREADY_REGISTERED = "One of these emails is already registered on another team.";

function constraintMessage(e: unknown): string | null {
  const c = violatedConstraint(e);
  if (c === "team_members_email_unique" || c === "team_members_user_id_unique") return ALREADY_REGISTERED;
  if (c === "team_members_one_leader") return "A team can only have one leader.";
  return null;
}

export async function createTeam(input: TeamFormInput): Promise<ActionResult<{ teamId: string }>> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const closed = await ensureRegistrationOpen();
  if (closed) return { ok: false, error: closed };

  const parsed = teamFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const { name, trackId, leader, members } = parsed.data;
  const leaderEmail = user.email.toLowerCase();

  if (members.some((m) => m.email === leaderEmail)) {
    return { ok: false, error: "You're already the team lead — don't add yourself as a member." };
  }

  const [track] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.isActive, true)));
  if (!track) return { ok: false, error: "That track isn't available." };
  const size = members.length + 1;
  if (size < track.minTeamSize || size > track.maxTeamSize) {
    return { ok: false, error: `${track.name} teams need ${track.minTeamSize}–${track.maxTeamSize} members including you.` };
  }

  try {
    const { teamId, inviteIds } = await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: teamMembers.id }).from(teamMembers).where(eq(teamMembers.userId, user.id));
      if (existing) throw new UserFacingError("You're already on a team.");

      const [{ n }] = await tx.execute<{ n: string }>(sql`select nextval(${teamCodeSeq.seqName}) as n`).then((r) => r.rows);
      const [team] = await tx
        .insert(teams)
        .values({ name, trackId, leaderId: user.id, teamCode: formatTeamCode(Number(n)), inviteCode: generateInviteCode() })
        .returning({ id: teams.id });

      const inserted = await tx
        .insert(teamMembers)
        .values([
          { ...leader, id: undefined, teamId: team.id, userId: user.id, isLeader: true, email: leaderEmail },
          ...members.map((m) => ({ ...m, id: undefined, teamId: team.id })),
        ])
        .returning({ id: teamMembers.id, isLeader: teamMembers.isLeader });
      return { teamId: team.id, inviteIds: inserted.filter((r) => !r.isLeader).map((r) => r.id) };
    });
    // After the commit, and best-effort: a mail problem must never undo the registration.
    await notifySafely("team invites", () => queueTeamInvites(teamId, inviteIds));
    await rememberName(user.id, leader.fullName);
    return { ok: true, data: { teamId } };
  } catch (e) {
    if (e instanceof UserFacingError) return { ok: false, error: e.message };
    const msg = constraintMessage(e);
    if (msg) return { ok: false, error: msg };
    throw e;
  }
}

export async function updateTeam(input: TeamFormInput): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const closed = await ensureRegistrationOpen();
  if (closed) return { ok: false, error: closed };

  const parsed = teamFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const { name, trackId, leader, members } = parsed.data;
  const leaderEmail = user.email.toLowerCase();
  if (members.some((m) => m.email === leaderEmail)) return { ok: false, error: "You're already listed as the team lead." };

  try {
    const { teamId, inviteIds } = await db.transaction(async (tx) => {
      // Lock the team row so concurrent edits / checkouts serialise.
      const [team] = await tx.select().from(teams).where(eq(teams.leaderId, user.id)).for("update");
      if (!team) throw new UserFacingError("Only the team lead can edit the team.");
      if (team.paymentStatus !== "UNPAID") throw new UserFacingError("This team has already paid, so its details are locked. Contact the organisers for changes.");

      const [track] = await tx.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.isActive, true)));
      if (!track) throw new UserFacingError("That track isn't available.");
      const size = members.length + 1;
      if (size < track.minTeamSize || size > track.maxTeamSize) {
        throw new UserFacingError(`${track.name} teams need ${track.minTeamSize}–${track.maxTeamSize} members including you.`);
      }

      // Any pending checkout was priced for the old team, so cancel it.
      await cancelOpenOrders(tx, team.id);
      await tx.update(teams).set({ name, trackId }).where(eq(teams.id, team.id));
      await tx
        .update(teamMembers)
        .set({ ...leader, id: undefined })
        .where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.isLeader, true)));

      const keepIds = members.flatMap((m) => (m.id ? [m.id] : []));
      await tx
        .delete(teamMembers)
        .where(
          and(
            eq(teamMembers.teamId, team.id),
            eq(teamMembers.isLeader, false),
            keepIds.length ? notInArray(teamMembers.id, keepIds) : sql`true`,
          ),
        );
      const owned = keepIds.length
        ? await tx.select({ id: teamMembers.id }).from(teamMembers).where(and(eq(teamMembers.teamId, team.id), inArray(teamMembers.id, keepIds)))
        : [];
      const ownedIds = new Set(owned.map((o) => o.id));

      const added: string[] = [];
      for (const m of members) {
        if (m.id && ownedIds.has(m.id)) {
          await tx.update(teamMembers).set({ ...m, id: undefined }).where(eq(teamMembers.id, m.id));
        } else {
          const [row] = await tx.insert(teamMembers).values({ ...m, id: undefined, teamId: team.id }).returning({ id: teamMembers.id });
          added.push(row.id);
        }
      }
      return { teamId: team.id, inviteIds: added };
    });
    await notifySafely("team invites", () => queueTeamInvites(teamId, inviteIds));
    await rememberName(user.id, leader.fullName);
    return { ok: true };
  } catch (e) {
    if (e instanceof UserFacingError) return { ok: false, error: e.message };
    const msg = constraintMessage(e);
    if (msg) return { ok: false, error: msg };
    throw e;
  }
}

export async function joinTeam(input: JoinTeamInput): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const closed = await ensureRegistrationOpen();
  if (closed) return { ok: false, error: closed };

  const parsed = joinTeamSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const { inviteCode, member } = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [team] = await tx.select().from(teams).where(eq(teams.inviteCode, inviteCode)).for("update");
      if (!team) throw new UserFacingError("No team has that invite code.");
      if (team.paymentStatus !== "UNPAID") throw new UserFacingError("That team has already paid, so it can't take new members.");
      const [track] = await tx.select().from(tracks).where(eq(tracks.id, team.trackId));
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(teamMembers)
        .where(eq(teamMembers.teamId, team.id));
      if (count >= track.maxTeamSize) throw new UserFacingError(`That team is full (${track.maxTeamSize} members).`);

      await cancelOpenOrders(tx, team.id); // headcount changed, so any pending checkout is stale
      await tx.insert(teamMembers).values({ ...member, teamId: team.id, userId: user.id, email: user.email.toLowerCase() });
    });
    await rememberName(user.id, member.fullName);
    return { ok: true };
  } catch (e) {
    if (e instanceof UserFacingError) return { ok: false, error: e.message };
    const msg = constraintMessage(e);
    if (msg) return { ok: false, error: msg === ALREADY_REGISTERED ? "You're already on a team." : msg };
    throw e;
  }
}

/**
 * Any member (lead included) can correct their own details: phone, college, food preference,
 * T-shirt size, GitHub. Allowed until registration closes, even after payment, because these
 * don't change the price but do drive catering and T-shirt orders.
 */
export async function updateMyDetails(input: MyDetailsInput): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  if (registrationState(await getEventSettings()) === "CLOSED") {
    return { ok: false, error: "Registration has closed, so details are locked. Contact the organisers for changes." };
  }
  const parsed = myDetailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const updated = await db.update(teamMembers).set(parsed.data).where(eq(teamMembers.userId, user.id)).returning({ id: teamMembers.id });
  if (!updated.length) return { ok: false, error: "You're not on a team yet." };
  await rememberName(user.id, parsed.data.fullName);
  return { ok: true };
}

class UserFacingError extends Error {}
