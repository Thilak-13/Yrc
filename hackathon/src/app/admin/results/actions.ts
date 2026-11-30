"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin/require-admin";
import { PUBLIC_EVENT_TAG } from "@/lib/landing-data";
import { addAward, removeAward, setResultsPublished, type AwardResult } from "@/lib/results/awards";
import { issueCertificates, type IssueResult } from "@/lib/results/certificates";

const NOT_ADMIN = { ok: false as const, error: "Only organisers can change results." };

export async function addAwardAction(input: unknown): Promise<AwardResult> {
  if (!(await currentAdmin())) return NOT_ADMIN;
  const parsed = z.object({ teamId: z.uuid(), title: z.string().max(80), rank: z.number().int().optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a team and give the award a title." };
  return addAward(parsed.data);
}

export async function removeAwardAction(id: unknown): Promise<AwardResult> {
  if (!(await currentAdmin())) return NOT_ADMIN;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "That award couldn't be found." };
  return removeAward(parsed.data);
}

export async function setResultsPublishedAction(publish: unknown): Promise<AwardResult> {
  if (!(await currentAdmin())) return NOT_ADMIN;
  const res = await setResultsPublished(publish === true);
  if (res.ok) updateTag(PUBLIC_EVENT_TAG); // the landing page links to the winners
  return res;
}

export async function issueCertificatesAction(input: unknown): Promise<{ ok: true; result: IssueResult } | { ok: false; error: string }> {
  if (!(await currentAdmin())) return NOT_ADMIN;
  const parsed = z.object({ participation: z.enum(["checked-in", "all-paid"]), notify: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those options couldn't be read." };
  return { ok: true, result: await issueCertificates(parsed.data) };
}
