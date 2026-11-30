/**
 * Awards are the source of truth for winners. Publishing results only reveals /winners (team
 * stages are left alone), so unpublishing is fully reversible.
 */
import { and, asc, desc, eq, inArray, max } from "drizzle-orm";
import { db } from "@/db";
import { awards, eventSettings, problemStatements, rounds, submissions, teamMembers, teams, tracks } from "@/db/schema";

export type AwardResult = { ok: true } | { ok: false; error: string };

export const AWARD_SUGGESTIONS = ["Winner", "First runner-up", "Second runner-up", "Best health & humanitarian hack", "Best open innovation", "Best first-time team", "People's choice"];

export async function listAwards() {
  return db
    .select({ id: awards.id, title: awards.title, rank: awards.rank, teamId: teams.id, teamCode: teams.teamCode, teamName: teams.name, trackName: tracks.name, consent: teams.showcaseConsent })
    .from(awards)
    .innerJoin(teams, eq(teams.id, awards.teamId))
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .orderBy(asc(awards.rank), asc(awards.createdAt));
}

/** Paid teams for the award picker, finalists first. */
export async function awardCandidates() {
  const rows = await db
    .select({ id: teams.id, teamCode: teams.teamCode, name: teams.name, stage: teams.stageStatus, trackName: tracks.name })
    .from(teams)
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .where(eq(teams.paymentStatus, "PAID"))
    .orderBy(asc(teams.teamCode));
  const finalist = (s: string) => s === "FINALIST" || s === "WINNER";
  return [...rows.filter((r) => finalist(r.stage)), ...rows.filter((r) => !finalist(r.stage))].map((r) => ({ ...r, finalist: finalist(r.stage) }));
}

export async function addAward(input: { teamId: string; title: string; rank?: number }): Promise<AwardResult> {
  const title = input.title.trim().replace(/\s+/g, " ");
  if (title.length < 2 || title.length > 60) return { ok: false, error: "Give the award a title of 2–60 characters." };
  const [team] = await db.select({ paid: teams.paymentStatus }).from(teams).where(eq(teams.id, input.teamId));
  if (!team || team.paid !== "PAID") return { ok: false, error: "Choose a registered team." };
  const [{ top }] = await db.select({ top: max(awards.rank) }).from(awards);
  const rank = input.rank && Number.isInteger(input.rank) && input.rank > 0 && input.rank <= 99 ? input.rank : (top ?? 0) + 1;
  const [row] = await db.insert(awards).values({ teamId: input.teamId, title, rank }).onConflictDoNothing().returning({ id: awards.id });
  return row ? { ok: true } : { ok: false, error: "That team already has an award with this title." };
}

export async function removeAward(id: string): Promise<AwardResult> {
  await db.delete(awards).where(eq(awards.id, id));
  return { ok: true };
}

export async function setResultsPublished(publish: boolean, now = new Date()): Promise<AwardResult> {
  if (publish && (await db.select({ id: awards.id }).from(awards).limit(1)).length === 0) return { ok: false, error: "Add at least one award before publishing." };
  await db.update(eventSettings).set({ resultsPublishedAt: publish ? now : null }).where(eq(eventSettings.id, 1));
  return { ok: true };
}

export type PublicAward = {
  id: string;
  title: string;
  rank: number;
  teamCode: string;
  teamName: string;
  trackName: string;
  problem: string | null;
  /** Only with the team's consent. */
  members: string[] | null;
  repoUrl: string | null;
  demoUrl: string | null;
};

/** The published results for /winners, or null while they're private. */
export async function getPublicResults(): Promise<{ publishedAt: Date; awards: PublicAward[] } | null> {
  const [s] = await db.select({ at: eventSettings.resultsPublishedAt }).from(eventSettings).where(eq(eventSettings.id, 1));
  if (!s?.at) return null;
  const rows = await db
    .select({ award: awards, team: teams, trackName: tracks.name, problem: problemStatements.title })
    .from(awards)
    .innerJoin(teams, eq(teams.id, awards.teamId))
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .leftJoin(problemStatements, eq(problemStatements.id, teams.problemStatementId))
    .orderBy(asc(awards.rank), asc(awards.createdAt));
  const consenting = rows.filter((r) => r.team.showcaseConsent).map((r) => r.team.id);
  const people = consenting.length
    ? await db.select({ teamId: teamMembers.teamId, name: teamMembers.fullName }).from(teamMembers).where(inArray(teamMembers.teamId, consenting)).orderBy(desc(teamMembers.isLeader), asc(teamMembers.createdAt))
    : [];
  // The latest round's links for each consenting team.
  const links = consenting.length
    ? await db
        .select({ teamId: submissions.teamId, repoUrl: submissions.repoUrl, demoUrl: submissions.liveDemoUrl, order: rounds.orderIndex })
        .from(submissions)
        .innerJoin(rounds, eq(rounds.id, submissions.roundId))
        .where(and(inArray(submissions.teamId, consenting)))
        .orderBy(desc(rounds.orderIndex))
    : [];
  return {
    publishedAt: s.at,
    awards: rows.map((r) => {
      const ok = r.team.showcaseConsent;
      const link = ok ? links.find((l) => l.teamId === r.team.id) : undefined;
      return {
        id: r.award.id,
        title: r.award.title,
        rank: r.award.rank,
        teamCode: r.team.teamCode,
        teamName: r.team.name,
        trackName: r.trackName,
        problem: r.problem,
        members: ok ? people.filter((p) => p.teamId === r.team.id).map((p) => p.name) : null,
        repoUrl: link?.repoUrl ?? null,
        demoUrl: link?.demoUrl ?? null,
      };
    }),
  };
}

/** The team lead decides whether the team's project may appear on the public winners page. */
export async function setShowcaseConsent(leaderUserId: string, consent: boolean): Promise<AwardResult> {
  const res = await db.update(teams).set({ showcaseConsent: consent }).where(eq(teams.leaderId, leaderUserId)).returning({ id: teams.id });
  return res.length ? { ok: true } : { ok: false, error: "Only the team lead can change this." };
}
