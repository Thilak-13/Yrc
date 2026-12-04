"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teams } from "@/db/schema";
import { currentAdmin } from "@/lib/admin/require-admin";
import { advanceFinale, initialFinale } from "@/lib/finale/state";
import { readFinale, saveFinale } from "@/lib/finale/store";

const inputSchema = z.discriminatedUnion("command", [
  z.object({ command: z.literal("configure"), revision: z.number().int().nonnegative(), queue: z.array(z.string()).min(1).max(500), pitchSeconds: z.number().int().min(30).max(1800), questionSeconds: z.number().int().min(30).max(1800) }),
  z.object({ command: z.enum(["next", "questions", "pause", "resume", "finish"]), revision: z.number().int().nonnegative() }),
]);

export async function finaleCandidates() {
  if (!(await currentAdmin())) return [];
  return db.select({ code: teams.teamCode }).from(teams).where(and(eq(teams.paymentStatus, "PAID"), inArray(teams.stageStatus, ["FINALIST", "WINNER"]))).orderBy(asc(teams.teamCode));
}

export async function controlFinale(input: unknown) {
  if (!(await currentAdmin())) return { ok: false, error: "Only organisers can control the finale." };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the queue and timer settings." };
  try {
    const data = parsed.data;
    const current = await readFinale();
    if (current.revision !== data.revision) return { ok: false, error: "Another organiser changed the finale. Wait for the latest update and retry." };
    let next;
    if (data.command === "configure") {
      if (!["ready", "finished"].includes(current.phase)) return { ok: false, error: "Finish the current session before replacing the queue." };
      const eligible = new Set((await finaleCandidates()).map((t) => t.code));
      if (new Set(data.queue).size !== data.queue.length || data.queue.some((code) => !eligible.has(code))) return { ok: false, error: "Use each paid finalist team code once." };
      next = { ...initialFinale, queue: data.queue, pitchSeconds: data.pitchSeconds, questionSeconds: data.questionSeconds, revision: current.revision + 1 };
    } else next = advanceFinale(current, data.command, Date.now());
    return await saveFinale(data.revision, next) ? { ok: true } : { ok: false, error: "Another organiser changed the finale. Refresh and retry." };
  } catch {
    return { ok: false, error: "Could not apply that change. Check the live connection and current timer state, then retry." };
  }
}
