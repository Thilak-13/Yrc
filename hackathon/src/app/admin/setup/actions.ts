"use server";

import { refresh, updateTag } from "next/cache";
import type { FormState } from "@/components/admin/admin-form";
import { currentAdmin } from "@/lib/admin/require-admin";
import { saveAddon, saveEventSettings, saveProblem, saveRound, saveTrack, SetupError } from "@/lib/admin/setup";
import { PUBLIC_EVENT_TAG } from "@/lib/landing-data";

async function run(save: () => Promise<unknown>, okMessage: string): Promise<FormState> {
  if (!(await currentAdmin())) return { ok: false, error: "Only admins can change the event setup." };
  try {
    await save();
  } catch (e) {
    if (e instanceof SetupError) return { ok: false, error: e.message };
    throw e;
  }
  updateTag(PUBLIC_EVENT_TAG); // the landing page shows the change on its next request
  refresh();
  return { ok: true, message: okMessage };
}

const fields = (fd: FormData) => Object.fromEntries(fd.entries());

export async function saveEventAction(_prev: FormState, fd: FormData) {
  return run(() => saveEventSettings(fields(fd)), "Event details saved.");
}
export async function saveTrackAction(_prev: FormState, fd: FormData) {
  return run(() => saveTrack(fields(fd)), "Track saved.");
}
export async function saveAddonAction(_prev: FormState, fd: FormData) {
  return run(() => saveAddon(fields(fd)), "Add-on saved.");
}
export async function saveProblemAction(_prev: FormState, fd: FormData) {
  return run(() => saveProblem(fields(fd)), "Problem statement saved.");
}
export async function saveRoundAction(_prev: FormState, fd: FormData) {
  return run(() => saveRound(fields(fd)), "Round saved.");
}
