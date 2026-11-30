/**
 * What judges see and save. Entries are locked abstracts in Round 1 and submissions with
 * something to judge after that. In blind rounds the team's name and people are never loaded
 * into the page, only its code, problem statement and work.
 */
import { and, asc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { evaluations, problemStatements, rounds, submissions, teamMembers, teams, tracks } from "@/db/schema";
import { formatISTDateTime } from "@/lib/event-format";
import { normaliseRole } from "@/lib/roles";
import { judgingOpen } from "./rules";
import { validateScores, weightedTotal } from "./scoring";

type Round = typeof rounds.$inferSelect;

const hasArtifacts = or(
  isNotNull(submissions.repoUrl),
  isNotNull(submissions.liveDemoUrl),
  isNotNull(submissions.deckUrl),
  isNotNull(submissions.deckPdfKey),
  isNotNull(submissions.videoUrl),
  isNotNull(submissions.videoKey),
  isNotNull(submissions.codeZipKey),
);

/** Teams with an entry in a round, in team-code order. */
export async function roundEntries(round: Pick<Round, "id" | "trackId" | "orderIndex">) {
  if (round.orderIndex === 1) {
    return db
      .select({ teamId: teams.id, teamCode: teams.teamCode, teamName: teams.name, problemId: teams.problemStatementId, submittedAt: teams.abstractLockedAt })
      .from(teams)
      .where(and(eq(teams.trackId, round.trackId), isNotNull(teams.abstractLockedAt), eq(teams.paymentStatus, "PAID")))
      .orderBy(asc(teams.teamCode));
  }
  return db
    .select({ teamId: teams.id, teamCode: teams.teamCode, teamName: teams.name, problemId: teams.problemStatementId, submittedAt: submissions.submittedAt })
    .from(submissions)
    .innerJoin(teams, eq(teams.id, submissions.teamId))
    .where(and(eq(submissions.roundId, round.id), hasArtifacts))
    .orderBy(asc(teams.teamCode));
}

async function problemsFor(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!wanted.length) return new Map<string, { code: string; title: string }>();
  const rows = await db.select({ id: problemStatements.id, code: problemStatements.code, title: problemStatements.title }).from(problemStatements).where(inArray(problemStatements.id, wanted));
  return new Map(rows.map((r) => [r.id, { code: r.code, title: r.title }]));
}

export type JudgeRound = {
  id: string;
  name: string;
  orderIndex: number;
  trackName: string;
  opensAt: Date;
  closesAt: Date;
  isBlind: boolean;
  judgingOpen: boolean;
  shortlistedAt: Date | null;
  entries: number;
  scoredByMe: number;
};

/** Every round of the active tracks with the judge's own progress. */
export async function getJudgeRounds(judgeId: string, now = new Date()): Promise<JudgeRound[]> {
  const rows = await db
    .select({ round: rounds, trackName: tracks.name })
    .from(rounds)
    .innerJoin(tracks, eq(tracks.id, rounds.trackId))
    .where(eq(tracks.isActive, true))
    .orderBy(asc(tracks.name), asc(rounds.orderIndex));
  const mine = await db.select({ roundId: evaluations.roundId, teamId: evaluations.teamId }).from(evaluations).where(eq(evaluations.judgeUserId, judgeId));
  return Promise.all(
    rows.map(async ({ round, trackName }) => {
      const entries = await roundEntries(round);
      const scored = new Set(mine.filter((m) => m.roundId === round.id).map((m) => m.teamId));
      return {
        id: round.id,
        name: round.name,
        orderIndex: round.orderIndex,
        trackName,
        opensAt: round.opensAt,
        closesAt: round.closesAt,
        isBlind: round.isBlindJudging,
        judgingOpen: judgingOpen(round, now),
        shortlistedAt: round.shortlistedAt,
        entries: entries.length,
        scoredByMe: entries.filter((e) => scored.has(e.teamId)).length,
      };
    }),
  );
}

export type QueueEntry = {
  teamId: string;
  teamCode: string;
  teamName: string | null;
  problem: { code: string; title: string } | null;
  submittedAt: Date | null;
  myTotal: number | null;
};

/** A round's entries with the judge's own score for each (team names withheld in blind rounds). */
export async function getRoundQueue(roundId: string, judgeId: string) {
  const [row] = await db.select({ round: rounds, trackName: tracks.name }).from(rounds).innerJoin(tracks, eq(tracks.id, rounds.trackId)).where(eq(rounds.id, roundId));
  if (!row) return null;
  const entries = await roundEntries(row.round);
  const mine = await db
    .select({ teamId: evaluations.teamId, total: evaluations.weightedTotal })
    .from(evaluations)
    .where(and(eq(evaluations.roundId, roundId), eq(evaluations.judgeUserId, judgeId)));
  const problems = await problemsFor(entries.map((e) => e.problemId));
  const blind = row.round.isBlindJudging;
  return {
    round: row.round,
    trackName: row.trackName,
    entries: entries.map<QueueEntry>((e) => ({
      teamId: e.teamId,
      teamCode: e.teamCode,
      teamName: blind ? null : e.teamName,
      problem: e.problemId ? (problems.get(e.problemId) ?? null) : null,
      submittedAt: e.submittedAt,
      myTotal: mine.find((m) => m.teamId === e.teamId)?.total ?? null,
    })),
  };
}

/** One entry for the scorepad, with the judge's saved score and the way to the next one. */
export async function getEntryForJudge(roundId: string, teamCode: string, judgeId: string) {
  const queue = await getRoundQueue(roundId, judgeId);
  if (!queue) return null;
  const at = queue.entries.findIndex((e) => e.teamCode === teamCode);
  if (at < 0) return null;
  const entry = queue.entries[at];
  const blind = queue.round.isBlindJudging;
  const [team] = await db.select({ abstractText: teams.abstractText, name: teams.name }).from(teams).where(eq(teams.id, entry.teamId));
  const people = blind
    ? null
    : await db.select({ fullName: teamMembers.fullName, institution: teamMembers.institution }).from(teamMembers).where(eq(teamMembers.teamId, entry.teamId)).orderBy(asc(teamMembers.createdAt));
  const [submission] =
    queue.round.orderIndex > 1 ? await db.select().from(submissions).where(and(eq(submissions.roundId, roundId), eq(submissions.teamId, entry.teamId))) : [];
  const [mine] = await db
    .select()
    .from(evaluations)
    .where(and(eq(evaluations.roundId, roundId), eq(evaluations.teamId, entry.teamId), eq(evaluations.judgeUserId, judgeId)));
  const others = [...queue.entries.slice(at + 1), ...queue.entries.slice(0, at)];
  return {
    round: queue.round,
    trackName: queue.trackName,
    position: at + 1,
    total: queue.entries.length,
    scoredCount: queue.entries.filter((e) => e.myTotal !== null).length,
    entry: { ...entry, teamName: blind ? null : team.name },
    people,
    abstract: queue.round.orderIndex === 1 ? (team.abstractText ?? "") : null,
    submission: submission ?? null,
    mine: mine ? { scores: mine.scoresJson, feedback: mine.privateFeedback ?? "", total: mine.weightedTotal, savedAt: mine.submittedAt } : null,
    prevCode: queue.entries[at - 1]?.teamCode ?? null,
    nextCode: queue.entries[at + 1]?.teamCode ?? null,
    nextUnscoredCode: others.find((e) => e.myTotal === null)?.teamCode ?? null,
  };
}

export type EvaluationResult = { ok: true; total: number } | { ok: false; error: string };

/** Saves (or updates) a judge's rubric scores for one entry, once the round has closed. */
export async function saveEvaluation(
  judge: { id: string; role: unknown },
  roundId: string,
  teamCode: string,
  input: { scores: Record<string, unknown>; feedback: string },
  now = new Date(),
): Promise<EvaluationResult> {
  const role = normaliseRole(judge.role);
  if (role !== "JUDGE" && role !== "ADMIN") return { ok: false, error: "Only judges can score entries. Mentors can read them." };
  const [round] = await db.select().from(rounds).where(eq(rounds.id, roundId));
  if (!round) return { ok: false, error: "That round couldn't be found." };
  if (!judgingOpen(round, now)) return { ok: false, error: `Judging opens when submissions close (${formatISTDateTime(round.closesAt)} IST).` };
  const entry = (await roundEntries(round)).find((e) => e.teamCode === teamCode);
  if (!entry) return { ok: false, error: "That team has no entry in this round." };
  const checked = validateScores(round.rubricJson, input.scores ?? {});
  if (!checked.ok) return checked;
  const feedback = (input.feedback ?? "").trim();
  if (feedback.length > 2000) return { ok: false, error: "Notes can be up to 2,000 characters." };
  const total = weightedTotal(round.rubricJson, checked.scores);
  const values = { scoresJson: checked.scores, weightedTotal: total, privateFeedback: feedback || null, submittedAt: now };
  await db
    .insert(evaluations)
    .values({ roundId, teamId: entry.teamId, judgeUserId: judge.id, ...values })
    .onConflictDoUpdate({ target: [evaluations.roundId, evaluations.teamId, evaluations.judgeUserId], set: values });
  return { ok: true, total };
}
