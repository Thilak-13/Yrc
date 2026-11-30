/**
 * Runs the GitHub check for submissions: once when a repository link is saved (is it public?),
 * and again soon after the round closes (record the head commit at the code freeze).
 */
import { and, asc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { rounds, submissions } from "@/db/schema";
import { getQueue, QUEUES } from "@/lib/queue";
import { checkRepo, parseGitHubRepo, type RepoCheckStatus } from "./github";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export async function verifySubmissionRepo(submissionId: string, now = new Date(), fetchImpl?: FetchLike): Promise<RepoCheckStatus | null> {
  const [row] = await db
    .select({ repoUrl: submissions.repoUrl, closesAt: rounds.closesAt })
    .from(submissions)
    .innerJoin(rounds, eq(rounds.id, submissions.roundId))
    .where(eq(submissions.id, submissionId));
  if (!row?.repoUrl) return null;
  const ref = parseGitHubRepo(row.repoUrl);
  const result = ref ? await checkRepo(ref, { freezeAt: row.closesAt, now, token: process.env.GITHUB_TOKEN || undefined, fetchImpl }) : { status: "NOT_FOUND" as const };
  const frozen = result.status === "VERIFIED" || result.status === "LATE_COMMITS";
  await db
    .update(submissions)
    .set({
      repoCheckStatus: result.status,
      repoCheckedAt: now,
      ...(frozen ? { verifiedCommitSha: result.sha, verifiedCommitAt: result.committedAt } : {}),
    })
    // Only if the link hasn't changed while we were checking.
    .where(and(eq(submissions.id, submissionId), eq(submissions.repoUrl, row.repoUrl)));
  return result.status;
}

/**
 * Submissions in rounds that closed in the last week whose repository hasn't been checked since
 * the freeze (or couldn't be reached 10+ minutes ago). Runs from the worker every couple of minutes.
 */
export async function verifyClosedRoundRepos(now = new Date(), limit = 25, fetchImpl?: FetchLike): Promise<{ checked: number }> {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const retryBefore = new Date(now.getTime() - 10 * 60_000);
  const due = await db
    .select({ id: submissions.id })
    .from(submissions)
    .innerJoin(rounds, eq(rounds.id, submissions.roundId))
    .where(
      and(
        isNotNull(submissions.repoUrl),
        lte(rounds.closesAt, now),
        gt(rounds.closesAt, weekAgo),
        or(
          isNull(submissions.repoCheckedAt),
          lt(submissions.repoCheckedAt, rounds.closesAt),
          and(eq(submissions.repoCheckStatus, "UNREACHABLE"), lt(submissions.repoCheckedAt, retryBefore)),
        ),
      ),
    )
    .orderBy(asc(rounds.closesAt), sql`${submissions.repoCheckedAt} nulls first`)
    .limit(limit);
  for (const { id } of due) await verifySubmissionRepo(id, now, fetchImpl);
  return { checked: due.length };
}

/** Checks a newly saved repository link in the background (inline when there's no queue). */
export async function queueRepoCheck(submissionId: string): Promise<void> {
  try {
    const q = getQueue(QUEUES.maintenance);
    // One check per submission per minute, however often the form is saved.
    if (q) await q.add("verify-repo", { submissionId }, { jobId: `verify-repo-${submissionId}-${Math.floor(Date.now() / 60_000)}`, attempts: 3 });
    else await verifySubmissionRepo(submissionId);
  } catch (e) {
    console.error("[submissions] repo check not queued:", (e as Error).message);
  }
}
