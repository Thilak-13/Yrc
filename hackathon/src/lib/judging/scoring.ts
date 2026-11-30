/**
 * Rubric scoring, shared by the judge's scorepad (live total), the server (stored total) and the
 * shortlist (ranking). Pure and type-only imports, so it is safe to use in client components.
 */
import type { RubricCriterion } from "@/db/schema";

export type ScoreCheck = { ok: true; scores: Record<string, number> } | { ok: false; error: string };

/** Every criterion needs a whole-number score between 0 and its maximum; nothing else is kept. */
export function validateScores(rubric: RubricCriterion[], input: Record<string, unknown>): ScoreCheck {
  if (rubric.length === 0) return { ok: false, error: "This round has no rubric yet." };
  const scores: Record<string, number> = {};
  for (const c of rubric) {
    const v = input[c.key];
    if (v === undefined || v === null || v === "") return { ok: false, error: `Score "${c.label}" before saving.` };
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isInteger(n) || n < 0 || n > c.maxScore) {
      return { ok: false, error: `"${c.label}" must be a whole number from 0 to ${c.maxScore}.` };
    }
    scores[c.key] = n;
  }
  return { ok: true, scores };
}

/**
 * Weighted total on a 0–100 scale, stored ×100 as an integer (87.25 → 8725). Each criterion
 * contributes score/max × its share of the total weight, so rubrics needn't add up to 100.
 */
export function weightedTotal(rubric: RubricCriterion[], scores: Record<string, number>): number {
  const totalWeight = rubric.reduce((sum, c) => sum + Math.max(0, c.weight), 0);
  if (totalWeight <= 0) return 0;
  const raw = rubric.reduce((sum, c) => {
    const s = Math.min(Math.max(scores[c.key] ?? 0, 0), c.maxScore);
    return sum + (c.maxScore > 0 ? (s / c.maxScore) * (Math.max(0, c.weight) / totalWeight) : 0);
  }, 0);
  return Math.round(raw * 100 * 100);
}

/** 8725 → "87.25" style display: whole numbers lose the decimals. */
export function formatScore(total: number): string {
  const v = total / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "");
}

export type ScoredEvaluation = { teamId: string; judgeId: string; weightedTotal: number };

export type Standing = {
  teamId: string;
  judges: number;
  /** Mean weighted total, 0–100. Null when nobody has scored the team. */
  average: number | null;
  /** Mean of per-judge z-scores (corrects for harsh or lenient judges). Null when unscored. */
  normalised: number | null;
};

export type RankBy = "average" | "normalised";

/**
 * Average and z-score-normalised standings. Each judge's totals are turned into z-scores against
 * that judge's own mean and spread; a judge who scored one team (or gave everyone the same score)
 * says nothing about relative quality, so those contribute 0.
 */
export function computeStandings(evaluations: ScoredEvaluation[], teamIds: string[]): Standing[] {
  const byJudge = new Map<string, number[]>();
  for (const e of evaluations) byJudge.set(e.judgeId, [...(byJudge.get(e.judgeId) ?? []), e.weightedTotal / 100]);
  const stats = new Map<string, { mean: number; sd: number }>();
  for (const [judge, values] of byJudge) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    stats.set(judge, { mean, sd });
  }
  return teamIds.map((teamId) => {
    const mine = evaluations.filter((e) => e.teamId === teamId);
    if (mine.length === 0) return { teamId, judges: 0, average: null, normalised: null };
    const average = mine.reduce((a, e) => a + e.weightedTotal / 100, 0) / mine.length;
    const z = mine.map((e) => {
      const { mean, sd } = stats.get(e.judgeId)!;
      return sd > 0 ? (e.weightedTotal / 100 - mean) / sd : 0;
    });
    return { teamId, judges: mine.length, average, normalised: z.reduce((a, b) => a + b, 0) / z.length };
  });
}

/** Best first. Unscored teams go last; ties fall back to the other measure, then more judges, then team code. */
export function rankStandings<T extends Standing>(rows: T[], by: RankBy, codeOf: (teamId: string) => string): T[] {
  const other: RankBy = by === "average" ? "normalised" : "average";
  const val = (r: T, k: RankBy) => r[k] ?? Number.NEGATIVE_INFINITY;
  return [...rows].sort(
    (a, b) =>
      val(b, by) - val(a, by) || val(b, other) - val(a, other) || b.judges - a.judges || codeOf(a.teamId).localeCompare(codeOf(b.teamId)),
  );
}
