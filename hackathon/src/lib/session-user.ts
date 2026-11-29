import { requireAuth } from "@/lib/auth-guard";
import { claimSeatsByEmail, getTeamForUser } from "@/lib/teams/queries";

/** Signed-in user plus their team (claiming any seat their lead reserved for their email first). */
export async function getUserAndTeam() {
  const session = await requireAuth();
  await claimSeatsByEmail(session.user.id, session.user.email);
  const team = await getTeamForUser(session.user.id);
  return { session, user: session.user, team };
}
