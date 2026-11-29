import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { problemStatements, rounds, teams } from "@/db/schema";
import type { Tx } from "@/lib/billing/stock";

/** A refusal with a message that is safe to show to the participant. */
export class ProblemLockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProblemLockError";
  }
}

export type LockResult =
  | { status: "locked"; problemStatementId: string; code: string; switchedFrom: string | null }
  | { status: "unchanged"; problemStatementId: string; code: string };

export type ReleaseResult = { status: "released"; code: string } | { status: "none" };

/** Locks the leader's team row and checks the rules shared by lock and release. */
async function lockTeamForChange(tx: Tx, leaderUserId: string, now: Date) {
  const [team] = await tx.select().from(teams).where(eq(teams.leaderId, leaderUserId)).for("update");
  if (!team) throw new ProblemLockError("Only the team lead can choose the team's problem statement.");
  if (team.paymentStatus !== "PAID") {
    throw new ProblemLockError("Complete your team's registration payment before choosing a problem statement.");
  }
  if (team.abstractLockedAt) {
    throw new ProblemLockError("Your idea abstract is locked, so your problem statement can no longer change.");
  }
  const [roundOne] = await tx
    .select({ closesAt: rounds.closesAt })
    .from(rounds)
    .where(and(eq(rounds.trackId, team.trackId), eq(rounds.orderIndex, 1)));
  if (roundOne && now >= roundOne.closesAt) throw new ProblemLockError("Problem selection closed when Round 1 ended.");
  return team;
}

/**
 * Locks (or switches) the leader's team onto a problem statement.
 *
 * Concurrency: the team row is locked first, then the target problem row with
 * SELECT … FOR UPDATE, so racing teams queue on the problem row and each sees the
 * current lockedCount. The cap is enforced here; the problem_statements_cap CHECK
 * constraint is only a backstop.
 */
export async function lockProblemStatement(leaderUserId: string, problemStatementId: string, now = new Date()): Promise<LockResult> {
  return db.transaction(async (tx) => {
    const team = await lockTeamForChange(tx, leaderUserId, now);

    if (team.problemStatementId === problemStatementId) {
      const [current] = await tx
        .select({ code: problemStatements.code })
        .from(problemStatements)
        .where(eq(problemStatements.id, problemStatementId));
      return { status: "unchanged" as const, problemStatementId, code: current?.code ?? "" };
    }

    const [problem] = await tx.select().from(problemStatements).where(eq(problemStatements.id, problemStatementId)).for("update");
    if (!problem || !problem.isActive) throw new ProblemLockError("That problem statement isn't available.");
    if (problem.trackId !== team.trackId) throw new ProblemLockError("That problem statement belongs to a different track.");
    if (problem.maxTeams !== null && problem.lockedCount >= problem.maxTeams) {
      throw new ProblemLockError(`${problem.code} is full — all ${problem.maxTeams} slots are taken. Please choose another.`);
    }

    let switchedFrom: string | null = null;
    if (team.problemStatementId) {
      const [old] = await tx
        .update(problemStatements)
        .set({ lockedCount: sql`greatest(${problemStatements.lockedCount} - 1, 0)` })
        .where(eq(problemStatements.id, team.problemStatementId))
        .returning({ code: problemStatements.code });
      switchedFrom = old?.code ?? null;
    }

    await tx
      .update(problemStatements)
      .set({ lockedCount: sql`${problemStatements.lockedCount} + 1` })
      .where(eq(problemStatements.id, problem.id));
    await tx.update(teams).set({ problemStatementId: problem.id }).where(eq(teams.id, team.id));

    return { status: "locked" as const, problemStatementId: problem.id, code: problem.code, switchedFrom };
  });
}

/** Frees the team's problem statement slot (same rules as locking). */
export async function releaseProblemStatement(leaderUserId: string, now = new Date()): Promise<ReleaseResult> {
  return db.transaction(async (tx) => {
    const team = await lockTeamForChange(tx, leaderUserId, now);
    if (!team.problemStatementId) return { status: "none" as const };

    const [old] = await tx
      .update(problemStatements)
      .set({ lockedCount: sql`greatest(${problemStatements.lockedCount} - 1, 0)` })
      .where(eq(problemStatements.id, team.problemStatementId))
      .returning({ code: problemStatements.code });
    await tx.update(teams).set({ problemStatementId: null }).where(eq(teams.id, team.id));
    return { status: "released" as const, code: old?.code ?? "" };
  });
}
