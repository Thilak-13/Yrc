"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { lockProblemStatement, ProblemLockError, releaseProblemStatement } from "@/lib/problems/lock";
import type { ActionResult } from "@/lib/teams/validation";

async function currentUser() {
  return (await auth.api.getSession({ headers: await headers() }))?.user ?? null;
}

export async function lockProblem(problemStatementId: unknown): Promise<ActionResult<{ code: string; switchedFrom: string | null }>> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const id = z.string().uuid().safeParse(problemStatementId);
  if (!id.success) return { ok: false, error: "That problem statement isn't available." };
  try {
    const res = await lockProblemStatement(user.id, id.data);
    return { ok: true, data: { code: res.code, switchedFrom: res.status === "locked" ? res.switchedFrom : null } };
  } catch (e) {
    if (e instanceof ProblemLockError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function releaseProblem(): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  try {
    await releaseProblemStatement(user.id);
    return { ok: true };
  } catch (e) {
    if (e instanceof ProblemLockError) return { ok: false, error: e.message };
    throw e;
  }
}
