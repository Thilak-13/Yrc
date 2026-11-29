"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { lockAbstract, saveAbstractDraft, type AbstractResult } from "@/lib/abstract/abstract";

async function currentUserId() {
  return (await auth.api.getSession({ headers: await headers() }))?.user.id ?? null;
}

export async function saveAbstractAction(text: unknown): Promise<AbstractResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const parsed = z.string().max(20_000).safeParse(text);
  if (!parsed.success) return { ok: false, error: "The abstract couldn't be read." };
  return saveAbstractDraft(userId, parsed.data);
}

export async function lockAbstractAction(): Promise<AbstractResult> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Please sign in again." };
  return lockAbstract(userId);
}
