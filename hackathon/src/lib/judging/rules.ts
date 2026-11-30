/**
 * Round rules shared by submissions, judging and shortlisting. Pure: callers pass the clock and
 * the rows, so the pages, the server actions and the tests apply exactly the same rules.
 */

export type StageStatus = "REGISTERED" | "CHECKED_IN" | "ROUND_1_PASSED" | "ROUND_2_PASSED" | "FINALIST" | "WINNER" | "ELIMINATED";
export type RoundPhase = "UPCOMING" | "OPEN" | "CLOSED";
export type PassStatus = "ROUND_1_PASSED" | "ROUND_2_PASSED" | "FINALIST";

/** Submission windows open and close strictly by server time. */
export function roundPhase(r: { opensAt: Date; closesAt: Date }, now: Date): RoundPhase {
  if (now < r.opensAt) return "UPCOMING";
  return now < r.closesAt ? "OPEN" : "CLOSED";
}

/** Judges score a round once it has closed, so every entry they see is final. */
export function judgingOpen(r: { closesAt: Date }, now: Date): boolean {
  return now >= r.closesAt;
}

const RANK: Record<Exclude<StageStatus, "ELIMINATED">, number> = {
  REGISTERED: 0,
  CHECKED_IN: 1,
  ROUND_1_PASSED: 2,
  ROUND_2_PASSED: 3,
  FINALIST: 4,
  WINNER: 5,
};

export function stageRank(s: StageStatus): number {
  return s === "ELIMINATED" ? -1 : RANK[s];
}

/** The stage a team reaches when shortlisted in a round. A track's last round leads to the finale. */
export function passStatusFor(round: { orderIndex: number }, lastOrderIndex: number): PassStatus {
  if (round.orderIndex >= lastOrderIndex) return "FINALIST";
  return round.orderIndex <= 1 ? "ROUND_1_PASSED" : "ROUND_2_PASSED";
}

export type RoundRef = { id: string; orderIndex: number; name: string; shortlistedAt: Date | null };

const lastIndex = (rounds: RoundRef[]) => Math.max(...rounds.map((r) => r.orderIndex));

/** Pass stage of the latest earlier round whose shortlist is out, if any. */
export function previousPassFor(round: RoundRef, rounds: RoundRef[]): PassStatus | null {
  const prev = rounds.filter((r) => r.orderIndex < round.orderIndex && r.shortlistedAt).sort((a, b) => b.orderIndex - a.orderIndex)[0];
  return prev ? passStatusFor(prev, lastIndex(rounds)) : null;
}

/** Why a team can't enter a round (its time window aside), or null when it can. */
export function entryBlocker(team: { paid: boolean; stage: StageStatus }, round: RoundRef, rounds: RoundRef[]): string | null {
  if (!team.paid) return "Complete your team's payment to take part in the rounds.";
  if (team.stage === "ELIMINATED") return "Your team wasn't shortlisted to continue, so later rounds are closed to you.";
  const last = lastIndex(rounds);
  for (const prev of rounds) {
    if (prev.orderIndex >= round.orderIndex || !prev.shortlistedAt) continue;
    if (stageRank(team.stage) < stageRank(passStatusFor(prev, last))) return `Only teams shortlisted in ${prev.name} can enter ${round.name}.`;
  }
  return null;
}

export type RoundOutcome = "PENDING" | "ADVANCED" | "NOT_ADVANCED";

/** What a team should be told about a round once its shortlist is out. */
export function roundOutcome(stage: StageStatus, round: RoundRef, rounds: RoundRef[]): RoundOutcome {
  if (!round.shortlistedAt) return "PENDING";
  return stageRank(stage) >= stageRank(passStatusFor(round, lastIndex(rounds))) ? "ADVANCED" : "NOT_ADVANCED";
}

export type ShortlistCandidate = { teamId: string; stage: StageStatus; checkedIn: boolean };
export type StageChange = { teamId: string; from: StageStatus; to: StageStatus };

/** Why a round's shortlist can't be (re)published right now, or null. */
export function shortlistBlocker(round: RoundRef, rounds: RoundRef[], resultsPublished: boolean, now: Date, closesAt: Date): string | null {
  if (resultsPublished) return "Results are published. Unpublish them before changing a shortlist.";
  if (!judgingOpen({ closesAt }, now)) return `${round.name} is still open for submissions.`;
  const later = rounds.find((r) => r.orderIndex > round.orderIndex && r.shortlistedAt);
  if (later) return `${later.name}'s shortlist is already out, so ${round.name}'s can't change now.`;
  return null;
}

/**
 * Stage changes that make a round's shortlist authoritative, so publishing again with another
 * cut-off is safe: the top `advance` candidates (best first) reach the round's pass stage, and
 * everyone else goes back to where they stood before this round, or out when `markOthers`.
 */
export function planShortlist(input: {
  round: RoundRef;
  rounds: RoundRef[];
  ranked: ShortlistCandidate[];
  advance: number;
  markOthers: boolean;
}): StageChange[] {
  const { round, rounds, ranked, markOthers } = input;
  const advance = Math.max(0, Math.min(Math.floor(input.advance), ranked.length));
  const target = passStatusFor(round, lastIndex(rounds));
  const previous = previousPassFor(round, rounds);
  const changes: StageChange[] = [];
  ranked.forEach((c, i) => {
    const baseline: StageStatus = previous ?? (c.checkedIn ? "CHECKED_IN" : "REGISTERED");
    const to: StageStatus = i < advance ? target : markOthers ? "ELIMINATED" : baseline;
    if (to !== c.stage) changes.push({ teamId: c.teamId, from: c.stage, to });
  });
  return changes;
}
