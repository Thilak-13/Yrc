import { z } from "zod";

export const finaleSchema = z.object({
  revision: z.number().int().nonnegative(),
  queue: z.array(z.string().regex(/^YRC27-\d+$/)).max(500),
  current: z.number().int().min(-1),
  phase: z.enum(["ready", "pitch", "questions", "paused", "finished"]),
  pausedPhase: z.enum(["pitch", "questions"]).nullable(),
  remainingMs: z.number().int().min(0).max(3_600_000),
  deadline: z.number().int().nonnegative().nullable(),
  pitchSeconds: z.number().int().min(30).max(1800),
  questionSeconds: z.number().int().min(30).max(1800),
});
export type FinaleState = z.infer<typeof finaleSchema>;
export const initialFinale: FinaleState = { revision: 0, queue: [], current: -1, phase: "ready", pausedPhase: null, remainingMs: 0, deadline: null, pitchSeconds: 300, questionSeconds: 180 };
export type FinaleCommand = "next" | "questions" | "pause" | "resume" | "finish";

export function advanceFinale(state: FinaleState, command: FinaleCommand, now: number): FinaleState {
  const next = { ...state, revision: state.revision + 1 };
  if (command === "next") {
    if (state.current + 1 >= state.queue.length) throw new Error("No teams remain in the queue.");
    next.current++;
    next.phase = "pitch";
    next.remainingMs = state.pitchSeconds * 1000;
    next.deadline = now + next.remainingMs;
  } else if (command === "questions") {
    if (state.phase !== "pitch") throw new Error("Start a pitch before questions.");
    next.phase = "questions";
    next.remainingMs = state.questionSeconds * 1000;
    next.deadline = now + next.remainingMs;
  } else if (command === "pause") {
    if (state.deadline === null || !["pitch", "questions"].includes(state.phase)) throw new Error("There is no running timer.");
    next.pausedPhase = state.phase === "questions" ? "questions" : "pitch";
    next.phase = "paused";
    next.remainingMs = Math.max(0, state.deadline - now);
    next.deadline = null;
  } else if (command === "resume") {
    if (state.phase !== "paused") throw new Error("The timer is not paused.");
    next.phase = state.pausedPhase ?? "pitch";
    next.deadline = now + state.remainingMs;
  } else {
    next.phase = "finished";
    next.deadline = null;
    next.remainingMs = 0;
  }
  return next;
}
