import { z } from "zod";

export const TSHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const DIETARY_PREFS = ["VEG", "NON_VEG", "JAIN"] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const memberSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: z.string().trim().min(2, "Enter a full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number")
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  institution: z.string().trim().min(2, "Enter your college or organisation").max(120),
  dietaryPref: z.enum(DIETARY_PREFS),
  tshirtSize: z.enum(TSHIRT_SIZES),
  githubUsername: optionalText(39).refine((v) => !v || /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(v), "Not a valid GitHub username"),
});

export const teamFormSchema = z
  .object({
    name: z.string().trim().min(2, "Team name is too short").max(40, "Keep the team name under 40 characters"),
    trackId: z.string().uuid("Choose a track"),
    leader: memberSchema.omit({ email: true }),
    members: z.array(memberSchema).max(7),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.members.forEach((m, i) => {
      if (seen.has(m.email)) ctx.addIssue({ code: "custom", path: ["members", i, "email"], message: "Each member needs a different email" });
      seen.add(m.email);
    });
  });

export const joinTeamSchema = z.object({
  inviteCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "Invite codes are 8 letters/numbers"),
  member: memberSchema.omit({ email: true, id: true }),
});

/** What a member may change about themselves (not their email, which is their sign-in). */
export const myDetailsSchema = memberSchema.omit({ id: true, email: true });

export type MemberInput = z.input<typeof memberSchema>;
export type MyDetailsInput = z.input<typeof myDetailsSchema>;
export type TeamFormInput = z.input<typeof teamFormSchema>;
export type JoinTeamInput = z.input<typeof joinTeamSchema>;

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function fieldErrorsOf(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".");
    out[key] ??= issue.message;
  }
  return out;
}
