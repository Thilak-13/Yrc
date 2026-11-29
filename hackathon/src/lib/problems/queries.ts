import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { problemStatements, rounds } from "@/db/schema";

export type ProblemFilters = {
  domain?: string | null;
  difficulty?: string | null;
  sponsor?: string | null;
  q?: string | null;
};

export type ProblemCard = {
  id: string;
  code: string;
  title: string;
  domain: string;
  difficulty: string | null;
  sponsor: string | null;
  descriptionMarkdown: string;
  maxTeams: number | null;
  lockedCount: number;
  /** null = unlimited */
  slotsLeft: number | null;
  isFull: boolean;
};

/** Escapes LIKE wildcards so search text is matched literally. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function slotsLeft(maxTeams: number | null, lockedCount: number): number | null {
  return maxTeams === null ? null : Math.max(0, maxTeams - lockedCount);
}

/** Active problem statements on a track, filtered, with remaining slots. */
export async function listProblemStatements(trackId: string, filters: ProblemFilters = {}): Promise<ProblemCard[]> {
  const where: SQL[] = [eq(problemStatements.trackId, trackId), eq(problemStatements.isActive, true)];
  if (filters.domain) where.push(eq(problemStatements.domain, filters.domain));
  if (filters.difficulty) where.push(eq(problemStatements.difficulty, filters.difficulty));
  if (filters.sponsor) where.push(eq(problemStatements.sponsor, filters.sponsor));
  const q = filters.q?.trim();
  if (q) {
    const pattern = `%${likeEscape(q.slice(0, 80))}%`;
    where.push(or(ilike(problemStatements.code, pattern), ilike(problemStatements.title, pattern))!);
  }

  const rows = await db
    .select()
    .from(problemStatements)
    .where(and(...where))
    .orderBy(asc(problemStatements.code));

  return rows.map((p) => {
    const left = slotsLeft(p.maxTeams, p.lockedCount);
    return {
      id: p.id,
      code: p.code,
      title: p.title,
      domain: p.domain,
      difficulty: p.difficulty,
      sponsor: p.sponsor,
      descriptionMarkdown: p.descriptionMarkdown,
      maxTeams: p.maxTeams,
      lockedCount: p.lockedCount,
      slotsLeft: left,
      isFull: left === 0,
    };
  });
}

/** Distinct filter values for a track's active problems (for the filter dropdowns). */
export async function problemFilterOptions(trackId: string) {
  const rows = await db
    .select({ domain: problemStatements.domain, difficulty: problemStatements.difficulty, sponsor: problemStatements.sponsor })
    .from(problemStatements)
    .where(and(eq(problemStatements.trackId, trackId), eq(problemStatements.isActive, true)));
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
  return {
    domains: uniq(rows.map((r) => r.domain)),
    difficulties: uniq(rows.map((r) => r.difficulty)),
    sponsors: uniq(rows.map((r) => r.sponsor)),
  };
}

/** The problem statement a team has locked, if any. */
export async function getTeamProblem(problemStatementId: string | null) {
  if (!problemStatementId) return null;
  const [row] = await db.select().from(problemStatements).where(eq(problemStatements.id, problemStatementId));
  return row ?? null;
}

/** Round 1 (orderIndex 1) for a track: its closing time is the deadline for choosing a problem. */
export async function getRoundOne(trackId: string) {
  const [row] = await db
    .select({ id: rounds.id, name: rounds.name, closesAt: rounds.closesAt })
    .from(rounds)
    .where(and(eq(rounds.trackId, trackId), eq(rounds.orderIndex, 1)));
  return row ?? null;
}
