import { describe, expect, it } from "vitest";
import { advanceFinale, initialFinale } from "./state";

describe("stage timer", () => {
  const ready = { ...initialFinale, queue: ["YRC27-001", "YRC27-002"] };
  it("advances a team and uses the server clock", () => {
    const state = advanceFinale(ready, "next", 1000);
    expect(state).toMatchObject({ current: 0, phase: "pitch", deadline: 301000, revision: 1 });
    expect(advanceFinale(state, "next", 2000).current).toBe(1);
  });
  it("preserves Q&A and remaining time across pause and resume", () => {
    const pitch = advanceFinale(ready, "next", 1000);
    const questions = advanceFinale(pitch, "questions", 2000);
    const paused = advanceFinale(questions, "pause", 12000);
    expect(paused.remainingMs).toBe(170000);
    expect(advanceFinale(paused, "resume", 50000)).toMatchObject({ phase: "questions", deadline: 220000 });
  });
  it("refuses invalid controls and stops the clock when finished", () => {
    expect(() => advanceFinale(initialFinale, "next", 0)).toThrow();
    expect(() => advanceFinale(ready, "questions", 0)).toThrow();
    expect(() => advanceFinale(ready, "resume", 0)).toThrow();
    const running = advanceFinale(ready, "next", 0);
    expect(advanceFinale(running, "finish", 0)).toMatchObject({ phase: "finished", deadline: null });
  });
  it("clamps an expired timer at zero when paused", () => {
    const running = advanceFinale(ready, "next", 0);
    expect(advanceFinale(running, "pause", 900000).remainingMs).toBe(0);
  });
});
