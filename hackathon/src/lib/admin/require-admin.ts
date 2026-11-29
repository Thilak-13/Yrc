import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { normaliseRole } from "@/lib/roles";

/** For Server Actions: they can be called directly, so each one re-checks the caller is an admin. */
export async function currentAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || normaliseRole(session.user.role) !== "ADMIN") return null;
  return session.user;
}
