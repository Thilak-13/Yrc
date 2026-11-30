"use server";

import { z } from "zod";
import { currentAdmin } from "@/lib/admin/require-admin";
import { publishShortlist, type PublishResult } from "@/lib/judging/shortlist";

const opts = z.object({
  advance: z.number().int().min(0).max(10_000),
  rankBy: z.enum(["average", "normalised"]),
  markOthers: z.boolean(),
  notify: z.boolean(),
});

export async function publishShortlistAction(roundId: unknown, options: unknown): Promise<PublishResult> {
  if (!(await currentAdmin())) return { ok: false, error: "Only organisers can publish a shortlist." };
  const id = z.uuid().safeParse(roundId);
  const o = opts.safeParse(options);
  if (!id.success || !o.success) return { ok: false, error: "Those settings couldn't be read. Refresh and try again." };
  return publishShortlist(id.data, o.data);
}
