"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { USER_ROLES } from "@/db/schema/auth";
import type { FormState } from "@/components/admin/admin-form";
import { PeopleError, setRoleByEmail } from "@/lib/admin/people";
import { currentAdmin } from "@/lib/admin/require-admin";
import { ROLE_LABELS } from "@/lib/roles";

const schema = z.object({ email: z.string().trim().toLowerCase().email(), role: z.enum(USER_ROLES) });

export async function setRoleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await currentAdmin();
  if (!admin) return { ok: false, error: "Only admins can change roles." };
  const parsed = schema.safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) return { ok: false, error: "Enter a valid email address and choose a role." };
  try {
    const r = await setRoleByEmail(admin.id, parsed.data.email, parsed.data.role);
    refresh();
    if (!r.changed) return { ok: true, message: `${r.email} is already ${ROLE_LABELS[r.role]}.` };
    return {
      ok: true,
      message: `${r.email} is now ${ROLE_LABELS[r.role]}.${r.signedOut ? " They've been signed out so the change applies now." : " It applies within a minute."}`,
    };
  } catch (e) {
    if (e instanceof PeopleError) return { ok: false, error: e.message };
    throw e;
  }
}
