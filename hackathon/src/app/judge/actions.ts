"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { saveEvaluation, type EvaluationResult } from "@/lib/judging/judging";

const args = z.object({
  roundId: z.uuid(),
  teamCode: z.string().regex(/^[A-Z0-9-]{3,24}$/),
  scores: z.record(z.string().max(60), z.unknown()),
  feedback: z.string().max(4000),
});

export async function saveEvaluationAction(roundId: unknown, teamCode: unknown, scores: unknown, feedback: unknown): Promise<EvaluationResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Please sign in again." };
  const parsed = args.safeParse({ roundId, teamCode, scores, feedback });
  if (!parsed.success) return { ok: false, error: "Those scores couldn't be read. Refresh the page and try again." };
  const { roundId: id, teamCode: code, scores: s, feedback: f } = parsed.data;
  return saveEvaluation({ id: session.user.id, role: session.user.role }, id, code, { scores: s, feedback: f });
}
