/**
 * Build-round submissions (Round 2 onwards; Round 1 is the idea abstract). Any team member can
 * save while the round is open; the server clock, payment and earlier shortlists decide who may.
 */
import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { rounds, submissions, teamMembers, teams, user, type RubricCriterion } from "@/db/schema";
import { formatISTDateTime } from "@/lib/event-format";
import { entryBlocker, roundOutcome, roundPhase, type RoundOutcome, type RoundPhase, type RoundRef } from "@/lib/judging/rules";
import { deleteObject, headObject, presignUpload, storageEnabled } from "@/lib/storage";
import { fieldErrorsOf } from "@/lib/teams/validation";
import type { RepoCheckStatus } from "./github";
import { checkUpload, isKeyFor, uploadKey, UPLOAD_KINDS, type UploadKind } from "./uploads";
import { submissionSchema } from "./validation";
import { queueRepoCheck } from "./verify";

export type SubmissionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Round = typeof rounds.$inferSelect;
type Submission = typeof submissions.$inferSelect;
type Team = typeof teams.$inferSelect;

class SubmissionError extends Error {}

export const toRoundRef = (r: Pick<Round, "id" | "orderIndex" | "name" | "shortlistedAt">): RoundRef => ({
  id: r.id,
  orderIndex: r.orderIndex,
  name: r.name,
  shortlistedAt: r.shortlistedAt,
});

const KEY_COLUMN = { deck: "deckPdfKey", video: "videoKey", code: "codeZipKey" } as const satisfies Record<UploadKind, keyof Submission>;

/** An entry judges can look at: at least one link or file. */
export function hasArtifacts(s: Pick<Submission, "repoUrl" | "liveDemoUrl" | "deckUrl" | "deckPdfKey" | "videoUrl" | "videoKey" | "codeZipKey">): boolean {
  return Boolean(s.repoUrl || s.liveDemoUrl || s.deckUrl || s.deckPdfKey || s.videoUrl || s.videoKey || s.codeZipKey);
}

export type SubmissionView = {
  repoUrl: string | null;
  liveDemoUrl: string | null;
  deckUrl: string | null;
  videoUrl: string | null;
  notes: string | null;
  files: Record<UploadKind, string | null>;
  repoCheckStatus: RepoCheckStatus | null;
  repoCheckedAt: Date | null;
  verifiedCommitSha: string | null;
  verifiedCommitAt: Date | null;
  savedAt: Date;
  savedBy: string | null;
};

export type TeamRound = {
  id: string;
  orderIndex: number;
  name: string;
  opensAt: Date;
  closesAt: Date;
  rubric: RubricCriterion[];
  phase: RoundPhase;
  isAbstract: boolean;
  blocker: string | null;
  outcome: RoundOutcome;
  entered: boolean;
  submission: SubmissionView | null;
};

const view = (s: Submission, savedBy: string | null): SubmissionView => ({
  repoUrl: s.repoUrl,
  liveDemoUrl: s.liveDemoUrl,
  deckUrl: s.deckUrl,
  videoUrl: s.videoUrl,
  notes: s.notes,
  files: { deck: s.deckPdfKey, video: s.videoKey, code: s.codeZipKey },
  repoCheckStatus: s.repoCheckStatus,
  repoCheckedAt: s.repoCheckedAt,
  verifiedCommitSha: s.verifiedCommitSha,
  verifiedCommitAt: s.verifiedCommitAt,
  savedAt: s.submittedAt,
  savedBy,
});

/** Every round of the team's track, with what the team can do in it right now. */
export async function getTeamRounds(team: Pick<Team, "id" | "trackId" | "paymentStatus" | "stageStatus" | "abstractLockedAt">, now = new Date()): Promise<TeamRound[]> {
  const trackRounds = await db.select().from(rounds).where(eq(rounds.trackId, team.trackId)).orderBy(asc(rounds.orderIndex));
  const subs = await db
    .select({ s: submissions, by: user.name })
    .from(submissions)
    .leftJoin(user, eq(user.id, submissions.submittedByUserId))
    .where(eq(submissions.teamId, team.id));
  const refs = trackRounds.map(toRoundRef);
  return trackRounds.map((r) => {
    const sub = subs.find((x) => x.s.roundId === r.id);
    const isAbstract = r.orderIndex === 1;
    return {
      id: r.id,
      orderIndex: r.orderIndex,
      name: r.name,
      opensAt: r.opensAt,
      closesAt: r.closesAt,
      rubric: r.rubricJson,
      phase: roundPhase(r, now),
      isAbstract,
      blocker: entryBlocker({ paid: team.paymentStatus === "PAID", stage: team.stageStatus }, toRoundRef(r), refs),
      outcome: roundOutcome(team.stageStatus, toRoundRef(r), refs),
      entered: isAbstract ? Boolean(team.abstractLockedAt) : Boolean(sub && hasArtifacts(sub.s)),
      submission: sub ? view(sub.s, sub.by) : null,
    };
  });
}

/** The caller's team (row-locked) and the round, once every rule for changing an entry passes. */
async function openEntry(tx: Tx, userId: string, roundId: string, now: Date) {
  const [m] = await tx.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, userId)).limit(1);
  if (!m) throw new SubmissionError("Join a team to submit.");
  const [team] = await tx.select().from(teams).where(eq(teams.id, m.teamId)).for("update");
  const trackRounds = await tx.select().from(rounds).where(eq(rounds.trackId, team.trackId)).orderBy(asc(rounds.orderIndex));
  const round = trackRounds.find((r) => r.id === roundId);
  if (!round) throw new SubmissionError("That round isn't part of your track.");
  if (round.orderIndex === 1) throw new SubmissionError("Round 1 is your idea abstract. Submit it from the Idea abstract page.");
  const phase = roundPhase(round, now);
  if (phase === "UPCOMING") throw new SubmissionError(`${round.name} opens ${formatISTDateTime(round.opensAt)}.`);
  if (phase === "CLOSED") throw new SubmissionError(`${round.name} closed ${formatISTDateTime(round.closesAt)}, so its entry can't change now.`);
  const blocker = entryBlocker({ paid: team.paymentStatus === "PAID", stage: team.stageStatus }, toRoundRef(round), trackRounds.map(toRoundRef));
  if (blocker) throw new SubmissionError(blocker);
  const [existing] = await tx.select().from(submissions).where(and(eq(submissions.teamId, team.id), eq(submissions.roundId, round.id)));
  return { team, round, existing: existing ?? null };
}

async function run<T>(fn: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof SubmissionError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Saves the links and notes (files are attached separately, as they finish uploading). */
export async function saveSubmission(userId: string, roundId: string, input: unknown, now = new Date()): Promise<SubmissionResult> {
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const fields = parsed.data;
  let recheck: string | null = null;
  const res = await run(() =>
    db.transaction(async (tx) => {
      const { team, round, existing } = await openEntry(tx, userId, roundId, now);
      const merged = { ...(existing ?? { deckPdfKey: null, videoKey: null, codeZipKey: null }), ...fields };
      if (!hasArtifacts(merged)) throw new SubmissionError("Add at least one thing for the judges: a repository, a demo, a deck or a video.");
      const repoChanged = fields.repoUrl !== (existing?.repoUrl ?? null);
      const repoReset = repoChanged ? { repoCheckStatus: null, repoCheckedAt: null, verifiedCommitSha: null, verifiedCommitAt: null } : {};
      const [row] = await tx
        .insert(submissions)
        .values({ teamId: team.id, roundId: round.id, ...fields, submittedAt: now, submittedByUserId: userId })
        .onConflictDoUpdate({
          target: [submissions.teamId, submissions.roundId],
          set: { ...fields, ...repoReset, submittedAt: now, submittedByUserId: userId },
        })
        .returning({ id: submissions.id, repoCheckedAt: submissions.repoCheckedAt });
      if (fields.repoUrl && (repoChanged || !row.repoCheckedAt)) recheck = row.id;
      return { ok: true as const };
    }),
  );
  if (res.ok && recheck) await queueRepoCheck(recheck);
  return res;
}

export type UploadTicket = { ok: true; url: string; key: string; headers: Record<string, string> } | { ok: false; error: string };

/** A presigned URL for one file, after checking its type and size and the round's rules. */
export async function requestUpload(userId: string, roundId: string, kind: UploadKind, file: { name: string; type: string; size: number }, now = new Date()): Promise<UploadTicket> {
  if (!storageEnabled()) return { ok: false, error: "File uploads aren't switched on yet. Paste a link instead." };
  const checked = checkUpload(kind, file);
  if (!checked.ok) return checked;
  return run(async () => {
    const { team, round } = await db.transaction((tx) => openEntry(tx, userId, roundId, now));
    const key = uploadKey(round.id, team.id, kind, checked.ext, randomBytes(9).toString("base64url"));
    const { url, headers } = await presignUpload(key, checked.contentType, file.size);
    return { ok: true as const, url, key, headers };
  });
}

/** Records a finished upload once the object is really there and within the limits. */
export async function attachUpload(userId: string, roundId: string, kind: UploadKind, key: string, now = new Date()): Promise<SubmissionResult> {
  if (!storageEnabled()) return { ok: false, error: "File uploads aren't switched on yet." };
  const column = KEY_COLUMN[kind];
  let replaced: string | null = null;
  const res = await run(() =>
    db.transaction(async (tx) => {
      const { team, round, existing } = await openEntry(tx, userId, roundId, now);
      if (!isKeyFor(key, round.id, team.id, kind)) throw new SubmissionError("That upload doesn't belong to your team's entry.");
      const head = await headObject(key);
      if (!head) throw new SubmissionError("The upload didn't finish. Please try again.");
      if (head.size > UPLOAD_KINDS[kind].maxBytes) {
        await deleteObject(key);
        throw new SubmissionError(`${UPLOAD_KINDS[kind].label} is larger than the limit.`);
      }
      replaced = existing?.[column] && existing[column] !== key ? existing[column] : null;
      await tx
        .insert(submissions)
        .values({ teamId: team.id, roundId: round.id, [column]: key, submittedAt: now, submittedByUserId: userId })
        .onConflictDoUpdate({ target: [submissions.teamId, submissions.roundId], set: { [column]: key, submittedAt: now, submittedByUserId: userId } });
      return { ok: true as const };
    }),
  );
  if (res.ok && replaced) await deleteObject(replaced);
  return res;
}

/** Removes an uploaded file from the entry while the round is open. */
export async function removeUpload(userId: string, roundId: string, kind: UploadKind, now = new Date()): Promise<SubmissionResult> {
  const column = KEY_COLUMN[kind];
  let removed: string | null = null;
  const res = await run(() =>
    db.transaction(async (tx) => {
      const { existing } = await openEntry(tx, userId, roundId, now);
      if (!existing?.[column]) return { ok: true as const };
      removed = existing[column];
      await tx.update(submissions).set({ [column]: null, submittedAt: now, submittedByUserId: userId }).where(eq(submissions.id, existing.id));
      return { ok: true as const };
    }),
  );
  if (res.ok && removed && storageEnabled()) await deleteObject(removed);
  return res;
}
