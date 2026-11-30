"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { attachUpload, removeUpload, requestUpload, saveSubmission, type SubmissionResult, type UploadTicket } from "@/lib/submissions/submissions";
import { isUploadKind } from "@/lib/submissions/uploads";
import { setShowcaseConsent, type AwardResult } from "@/lib/results/awards";

const SIGNED_OUT = { ok: false as const, error: "Please sign in again." };
const BAD_REQUEST = { ok: false as const, error: "That request couldn't be read. Refresh the page and try again." };

const roundId = z.uuid();
const fileInfo = z.object({ name: z.string().min(1).max(200), type: z.string().max(120), size: z.number().int().positive() });

async function currentUserId() {
  return (await auth.api.getSession({ headers: await headers() }))?.user.id ?? null;
}

export async function saveSubmissionAction(round: unknown, input: unknown): Promise<SubmissionResult> {
  const userId = await currentUserId();
  if (!userId) return SIGNED_OUT;
  const r = roundId.safeParse(round);
  if (!r.success) return BAD_REQUEST;
  return saveSubmission(userId, r.data, input);
}

export async function requestUploadAction(round: unknown, kind: unknown, file: unknown): Promise<UploadTicket> {
  const userId = await currentUserId();
  if (!userId) return SIGNED_OUT;
  const r = roundId.safeParse(round);
  const f = fileInfo.safeParse(file);
  if (!r.success || !f.success || !isUploadKind(kind)) return BAD_REQUEST;
  return requestUpload(userId, r.data, kind, f.data);
}

export async function attachUploadAction(round: unknown, kind: unknown, key: unknown): Promise<SubmissionResult> {
  const userId = await currentUserId();
  if (!userId) return SIGNED_OUT;
  const r = roundId.safeParse(round);
  const k = z.string().min(1).max(300).safeParse(key);
  if (!r.success || !k.success || !isUploadKind(kind)) return BAD_REQUEST;
  return attachUpload(userId, r.data, kind, k.data);
}

export async function removeUploadAction(round: unknown, kind: unknown): Promise<SubmissionResult> {
  const userId = await currentUserId();
  if (!userId) return SIGNED_OUT;
  const r = roundId.safeParse(round);
  if (!r.success || !isUploadKind(kind)) return BAD_REQUEST;
  return removeUpload(userId, r.data, kind);
}

export async function setShowcaseConsentAction(consent: unknown): Promise<AwardResult> {
  const userId = await currentUserId();
  if (!userId) return SIGNED_OUT;
  if (typeof consent !== "boolean") return BAD_REQUEST;
  return setShowcaseConsent(userId, consent);
}
