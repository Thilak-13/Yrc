/**
 * Organisers' view of a round: every candidate's average and normalised score, each judge's
 * progress, and one-click publishing of the shortlist (which moves team stages and can email
 * every team its result).
 */
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { entitlements, evaluations, eventSettings, problemStatements, rounds, teamMembers, teams, tracks, user } from "@/db/schema";
import { sendEmailJob } from "@/lib/notifications";
import { getQueue, QUEUES } from "@/lib/queue";
import { roundEntries } from "./judging";
import { entryBlocker, passStatusFor, planShortlist, shortlistBlocker, type RoundRef, type StageStatus } from "./rules";
import { computeStandings, rankStandings, type RankBy, type Standing } from "./scoring";

type Round = typeof rounds.$inferSelect;
const toRef = (r: Round): RoundRef => ({ id: r.id, orderIndex: r.orderIndex, name: r.name, shortlistedAt: r.shortlistedAt });

export const STAGE_LABEL: Record<StageStatus, string> = {
  REGISTERED: "Registered",
  CHECKED_IN: "Checked in",
  ROUND_1_PASSED: "Round 1 passed",
  ROUND_2_PASSED: "Round 2 passed",
  FINALIST: "Finalist",
  WINNER: "Winner",
  ELIMINATED: "Not advancing",
};

export type StandingRow = Standing & {
  teamCode: string;
  teamName: string;
  problemCode: string | null;
  stage: StageStatus;
  entered: boolean;
  checkedIn: boolean;
  scores: { judgeId: string; judge: string; total: number }[];
};

/** All rounds of active tracks, for the round picker. */
export async function listRounds() {
  return db
    .select({ id: rounds.id, name: rounds.name, orderIndex: rounds.orderIndex, opensAt: rounds.opensAt, closesAt: rounds.closesAt, shortlistedAt: rounds.shortlistedAt, trackName: tracks.name })
    .from(rounds)
    .innerJoin(tracks, eq(tracks.id, rounds.trackId))
    .where(eq(tracks.isActive, true))
    .orderBy(asc(tracks.name), asc(rounds.orderIndex));
}

export async function getRoundStandings(roundId: string, now = new Date()) {
  const [row] = await db.select({ round: rounds, trackName: tracks.name }).from(rounds).innerJoin(tracks, eq(tracks.id, rounds.trackId)).where(eq(rounds.id, roundId));
  if (!row) return null;
  const trackRounds = await db.select().from(rounds).where(eq(rounds.trackId, row.round.trackId)).orderBy(asc(rounds.orderIndex));
  const refs = trackRounds.map(toRef);
  const ref = toRef(row.round);
  const entries = await roundEntries(row.round);
  const entered = new Set(entries.map((e) => e.teamId));

  // Candidates: everyone with an entry, plus paid teams still eligible who didn't enter (they rank last).
  const paid = await db
    .select({ id: teams.id, teamCode: teams.teamCode, name: teams.name, stage: teams.stageStatus, problemId: teams.problemStatementId })
    .from(teams)
    .where(and(eq(teams.trackId, row.round.trackId), eq(teams.paymentStatus, "PAID")));
  const candidates = paid.filter((t) => entered.has(t.id) || entryBlocker({ paid: true, stage: t.stage }, ref, refs) === null);
  const ids = candidates.map((c) => c.id);

  const evals = ids.length
    ? await db
        .select({ teamId: evaluations.teamId, judgeId: evaluations.judgeUserId, total: evaluations.weightedTotal, judge: user.name })
        .from(evaluations)
        .innerJoin(user, eq(user.id, evaluations.judgeUserId))
        .where(and(eq(evaluations.roundId, roundId), inArray(evaluations.teamId, ids)))
    : [];
  const standings = computeStandings(
    evals.map((e) => ({ teamId: e.teamId, judgeId: e.judgeId, weightedTotal: e.total })),
    ids,
  );
  const checkedIn = new Set(
    ids.length
      ? (
          await db
            .selectDistinct({ teamId: teamMembers.teamId })
            .from(entitlements)
            .innerJoin(teamMembers, eq(teamMembers.id, entitlements.teamMemberId))
            .where(and(inArray(teamMembers.teamId, ids), eq(entitlements.entitlementType, "GATE_CHECKIN"), isNotNull(entitlements.redeemedAt)))
        ).map((r) => r.teamId)
      : [],
  );
  const problemIds = [...new Set(candidates.map((c) => c.problemId).filter((x): x is string => Boolean(x)))];
  const problems = new Map(
    problemIds.length ? (await db.select({ id: problemStatements.id, code: problemStatements.code }).from(problemStatements).where(inArray(problemStatements.id, problemIds))).map((p) => [p.id, p.code]) : [],
  );

  const rows: StandingRow[] = standings.map((s) => {
    const t = candidates.find((c) => c.id === s.teamId)!;
    return {
      ...s,
      teamCode: t.teamCode,
      teamName: t.name,
      problemCode: t.problemId ? (problems.get(t.problemId) ?? null) : null,
      stage: t.stage,
      entered: entered.has(t.id),
      checkedIn: checkedIn.has(t.id),
      scores: evals.filter((e) => e.teamId === s.teamId).map((e) => ({ judgeId: e.judgeId, judge: e.judge, total: e.total })),
    };
  });

  // Judges' progress: everyone with the judge role, plus anyone else (e.g. an organiser) who scored.
  const judges = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.role, "JUDGE"));
  for (const e of evals) if (!judges.some((j) => j.id === e.judgeId)) judges.push({ id: e.judgeId, name: e.judge });
  const progress = judges
    .map((j) => ({ id: j.id, name: j.name, scored: evals.filter((e) => e.judgeId === j.id && entered.has(e.teamId)).length }))
    .sort((a, b) => b.scored - a.scored || a.name.localeCompare(b.name));

  const [settings] = await db.select({ resultsPublishedAt: eventSettings.resultsPublishedAt }).from(eventSettings);
  const last = Math.max(...refs.map((r) => r.orderIndex));
  return {
    round: row.round,
    trackName: row.trackName,
    rounds: refs,
    entries: entries.length,
    rows,
    progress,
    passStage: passStatusFor(ref, last),
    blocker: shortlistBlocker(ref, refs, Boolean(settings?.resultsPublishedAt), now, row.round.closesAt),
  };
}

export type PublishOptions = { advance: number; rankBy: RankBy; markOthers: boolean; notify: boolean };
export type PublishResult = { ok: true; advanced: number; notAdvanced: number; changed: number; emailed: number } | { ok: false; error: string };

/** Applies the shortlist (stage changes are authoritative, so publishing again with a new cut-off is safe). */
export async function publishShortlist(roundId: string, opts: PublishOptions, now = new Date()): Promise<PublishResult> {
  if (!Number.isInteger(opts.advance) || opts.advance < 0) return { ok: false, error: "Choose how many teams go through." };
  let notify: { teamId: string; advanced: boolean }[] = [];
  const res = await db.transaction(async (tx): Promise<PublishResult> => {
    // One publish per round at a time: the second waits here, then sees the first one's result.
    await tx.select({ id: rounds.id }).from(rounds).where(eq(rounds.id, roundId)).for("update");
    const s = await getRoundStandings(roundId, now);
    if (!s) return { ok: false, error: "That round couldn't be found." };
    if (s.blocker) return { ok: false, error: s.blocker };
    if (s.rows.length === 0) return { ok: false, error: "There are no teams to shortlist in this round." };
    const ranked = rankStandings(s.rows, opts.rankBy, (id) => s.rows.find((r) => r.teamId === id)!.teamCode);
    const advance = Math.min(opts.advance, ranked.length);
    const changes = planShortlist({ round: toRef(s.round), rounds: s.rounds, ranked: ranked.map((r) => ({ teamId: r.teamId, stage: r.stage, checkedIn: r.checkedIn })), advance, markOthers: opts.markOthers });
    for (const c of changes) await tx.update(teams).set({ stageStatus: c.to }).where(eq(teams.id, c.teamId));
    await tx.update(rounds).set({ shortlistedAt: now }).where(eq(rounds.id, roundId));
    // Results go to teams that entered (a team that sent nothing isn't told it lost).
    notify = ranked.map((r, i) => ({ teamId: r.teamId, advanced: i < advance, entered: r.entered })).filter((r) => r.entered);
    return { ok: true, advanced: advance, notAdvanced: ranked.length - advance, changed: changes.length, emailed: 0 };
  });
  if (res.ok && opts.notify && notify.length) {
    const q = getQueue(QUEUES.email);
    for (const n of notify) {
      const job = { kind: "round-result" as const, roundId, teamId: n.teamId, advanced: n.advanced };
      try {
        if (q) await q.add(job.kind, job, { jobId: `round-result-${roundId}-${n.teamId}-${now.getTime()}` });
        else await sendEmailJob(job);
      } catch (e) {
        console.error("[shortlist] result email not queued:", (e as Error).message);
      }
    }
    return { ...res, emailed: notify.length };
  }
  return res;
}
