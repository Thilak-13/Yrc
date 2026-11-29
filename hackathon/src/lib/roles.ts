import type { UserRole } from "@/db/schema/auth";

export type { UserRole };

export const ALL_ROLES: UserRole[] = ["PARTICIPANT", "MENTOR", "JUDGE", "VOLUNTEER", "ADMIN"];
export const JUDGE_ROLES: UserRole[] = ["JUDGE", "MENTOR", "ADMIN"];
export const SCANNER_ROLES: UserRole[] = ["VOLUNTEER", "ADMIN"];
export const ADMIN_ROLES: UserRole[] = ["ADMIN"];

export function normaliseRole(role: unknown): UserRole {
  return ALL_ROLES.includes(role as UserRole) ? (role as UserRole) : "PARTICIPANT";
}

/** Where /onboarding sends a signed-in user. */
export function homeForRole(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "JUDGE":
    case "MENTOR":
      return "/judge";
    case "VOLUNTEER":
      return "/scanner";
    default:
      return "/dashboard";
  }
}

/** Emails listed in ADMIN_EMAILS (comma-separated) become ADMIN when their account is created. */
export function isBootstrapAdmin(email: string, adminEmails = process.env.ADMIN_EMAILS ?? ""): boolean {
  const target = email.trim().toLowerCase();
  return adminEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(target);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  PARTICIPANT: "Participant",
  MENTOR: "Mentor",
  JUDGE: "Judge",
  VOLUNTEER: "Volunteer",
  ADMIN: "Admin",
};
