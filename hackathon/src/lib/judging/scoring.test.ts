import { describe, expect, it } from "vitest";
import { computeStandings, formatScore, rankStandings, validateScores, weightedTotal } from "./scoring";

const IDEA = [
  { key: "problem", label: "Problem understanding", maxScore: 10, weight: 30 },
  { key: "innovation", label: "Innovation", maxScore: 10, weight: 40 },
  { key: "feasibility", label: "Feasibility", maxScore: 10, weight: 30 },
];

describe("validateScores", () => {
  it("needs a whole-number score for every criterion and drops anything else", () => {
    expect(validateScores(IDEA, { problem: 8, innovation: "9", feasibility: 7, extra: 99 })).toEqual({
      ok: true,
      scores: { problem: 8, innovation: 9, feasibility: 7 },
    });
    expect(validateScores(IDEA, { problem: 8, innovation: 9 })).toEqual({ ok: false, error: 'Score "Feasibility" before saving.' });
    expect(validateScores(IDEA, { problem: 8.5, innovation: 9, feasibility: 7 })).toMatchObject({ ok: false });
    expect(validateScores(IDEA, { problem: 11, innovation: 9, feasibility: 7 })).toEqual({
      ok: false,
      error: '"Problem understanding" must be a whole number from 0 to 10.',
    });
    expect(validateScores([], {})).toMatchObject({ ok: false });
  });
});

describe("weightedTotal", () => {
  it("weights each criterion by its share, on a 0–100 scale stored ×100", () => {
    expect(weightedTotal(IDEA, { problem: 8, innovation: 9, feasibility: 7 })).toBe(8100); // 24 + 36 + 21
    expect(weightedTotal(IDEA, { problem: 10, innovation: 10, feasibility: 10 })).toBe(10000);
    expect(weightedTotal(IDEA, { problem: 0, innovation: 0, feasibility: 0 })).toBe(0);
  });

  it("works when weights don't add up to 100", () => {
    const rubric = [
      { key: "a", label: "A", maxScore: 10, weight: 1 },
      { key: "b", label: "B", maxScore: 5, weight: 3 },
    ];
    expect(weightedTotal(rubric, { a: 10, b: 0 })).toBe(2500);
    expect(weightedTotal(rubric, { a: 0, b: 5 })).toBe(7500);
  });

  it("formats totals for display", () => {
    expect([formatScore(8100), formatScore(8725), formatScore(8750)]).toEqual(["81", "87.25", "87.5"]);
  });
});

describe("standings", () => {
  // Judge A is harsh and scored t1 above t2; judge B is lenient and scored t2 above t3.
  const evals = [
    { teamId: "t1", judgeId: "A", weightedTotal: 6000 },
    { teamId: "t2", judgeId: "A", weightedTotal: 4000 },
    { teamId: "t2", judgeId: "B", weightedTotal: 9500 },
    { teamId: "t3", judgeId: "B", weightedTotal: 8500 },
  ];
  const rows = computeStandings(evals, ["t1", "t2", "t3", "t4"]);
  const code = (id: string) => id;

  it("averages totals and normalises each judge's leniency away", () => {
    expect(rows.map((r) => [r.teamId, r.judges, r.average])).toEqual([
      ["t1", 1, 60],
      ["t2", 2, 67.5],
      ["t3", 1, 85],
      ["t4", 0, null],
    ]);
    expect(rows.map((r) => (r.normalised === null ? null : Number(r.normalised.toFixed(6))))).toEqual([1, 0, -1, null]);
  });

  it("ranks by the chosen measure with unscored teams last", () => {
    expect(rankStandings(rows, "average", code).map((r) => r.teamId)).toEqual(["t3", "t2", "t1", "t4"]);
    expect(rankStandings(rows, "normalised", code).map((r) => r.teamId)).toEqual(["t1", "t2", "t3", "t4"]);
  });

  it("gives no z-score weight to a judge who scored one team or gave everyone the same score", () => {
    const flat = computeStandings(
      [
        { teamId: "t1", judgeId: "A", weightedTotal: 7000 },
        { teamId: "t2", judgeId: "A", weightedTotal: 7000 },
        { teamId: "t3", judgeId: "B", weightedTotal: 9000 },
      ],
      ["t1", "t2", "t3"],
    );
    expect(flat.map((r) => r.normalised)).toEqual([0, 0, 0]);
  });

  it("breaks ties on the other measure, then judge count, then team code", () => {
    const tied = [
      { teamId: "b", judges: 1, average: 80, normalised: 0.5 },
      { teamId: "a", judges: 2, average: 80, normalised: 0.5 },
      { teamId: "c", judges: 2, average: 80, normalised: 0.5 },
      { teamId: "d", judges: 2, average: 80, normalised: 0.9 },
    ];
    expect(rankStandings(tied, "average", code).map((r) => r.teamId)).toEqual(["d", "a", "c", "b"]);
  });
});
