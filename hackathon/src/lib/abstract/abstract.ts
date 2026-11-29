import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { problemStatements, rounds, teams } from "@/db/schema";
import { abstractDraftSchema, abstractFinalSchema } from "./validation";

export type AbstractResult = { ok: true } | { ok: false; error: string };

export type AbstractState = {
  teamId: string;
  text: string;
  lockedAt: Date | null;
  deadline: Date | null;
  roundName: string | null;
  roundClosed: boolean;
  paid: boolean;
  problem: { code: string; title: string } | null;
};

class AbstractError extends Error {}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Round 1 (orderIndex 1) of a track: its closing time is the abstract deadline. */
async function roundOneFor(q: Pick<Tx, "select">, trackId: string) {
  const [r] = await q
    .select({ name: rounds.name, closesAt: rounds.closesAt })
    .from(rounds)
    .where(and(eq(rounds.trackId, trackId), eq(rounds.orderIndex, 1)));
  return r ?? null;
}

const isClosed = (deadline: Date | null, now: Date) => (deadline ? now >= deadline : false);

export async function getAbstractState(teamId: string, now = new Date()): Promise<AbstractState | null> {
  const [row] = await db
    .select({ team: teams, problemCode: problemStatements.code, problemTitle: problemStatements.title })
    .from(teams)
    .leftJoin(problemStatements, eq(problemStatements.id, teams.problemStatementId))
    .where(eq(teams.id, teamId));
  if (!row) return null;
  const r1 = await roundOneFor(db, row.team.trackId);
  return {
    teamId,
    text: row.team.abstractText ?? "",
    lockedAt: row.team.abstractLockedAt,
    deadline: r1?.closesAt ?? null,
    roundName: r1?.name ?? null,
    roundClosed: isClosed(r1?.closesAt ?? null, now),
    paid: row.team.paymentStatus === "PAID",
    problem: row.problemCode && row.problemTitle ? { code: row.problemCode, title: row.problemTitle } : null,
  };
}

/** Loads and row-locks the caller's team, enforcing the rules shared by save and lock. */
async function lockedTeamForLeader(tx: Tx, leaderUserId: string, now: Date) {
  const [team] = await tx.select().from(teams).where(eq(teams.leaderId, leaderUserId)).for("update");
  if (!team) throw new AbstractError("Only the team lead can edit the idea abstract.");
  if (team.paymentStatus !== "PAID") throw new AbstractError("Complete your team's payment before submitting an abstract.");
  if (team.abstractLockedAt) throw new AbstractError("Your abstract is already submitted and can no longer be changed.");
  const r1 = await roundOneFor(tx, team.trackId);
  if (isClosed(r1?.closesAt ?? null, now)) {
    throw new AbstractError("The Round 1 deadline has passed, so abstracts can no longer be changed.");
  }
  return team;
}

async function run(fn: () => Promise<void>): Promise<AbstractResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof AbstractError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Saves a work-in-progress abstract (team lead only, paid team, before lock and deadline). */
export async function saveAbstractDraft(leaderUserId: string, text: string, now = new Date()): Promise<AbstractResult> {
  const parsed = abstractDraftSchema.safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  return run(() =>
    db.transaction(async (tx) => {
      const team = await lockedTeamForLeader(tx, leaderUserId, now);
      await tx.update(teams).set({ abstractText: parsed.data }).where(eq(teams.id, team.id));
    }),
  );
}

/** Submits the saved abstract for Round 1. Irreversible: afterwards it is read-only for everyone. */
export async function lockAbstract(leaderUserId: string, now = new Date()): Promise<AbstractResult> {
  return run(() =>
    db.transaction(async (tx) => {
      const team = await lockedTeamForLeader(tx, leaderUserId, now);
      if (!team.problemStatementId) {
        throw new AbstractError("Choose and lock a problem statement before submitting your abstract.");
      }
      const parsed = abstractFinalSchema.safeParse(team.abstractText ?? "");
      if (!parsed.success) {
        throw new AbstractError(`Save a complete abstract first: ${parsed.error.issues[0].message.toLowerCase()}.`);
      }
      await tx.update(teams).set({ abstractLockedAt: now }).where(eq(teams.id, team.id));
    }),
  );
}
