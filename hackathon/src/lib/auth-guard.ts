import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, type Session } from "@/lib/auth";
import { normaliseRole, type UserRole } from "@/lib/roles";

export async function getServerSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireAuth(): Promise<Session> {
  const session = await getServerSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<Session> {
  const session = await requireAuth();
  if (!allowedRoles.includes(normaliseRole(session.user.role))) {
    redirect("/dashboard?error=unauthorized");
  }
  return session;
}
