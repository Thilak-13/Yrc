import { z } from "zod";
import { parseGitHubRepo, repoUrl } from "./github";

function isHttpsLink(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

const blankToNull = (v: string) => v || null;

const link = (label: string) =>
  z
    .string()
    .trim()
    .max(500, `${label} is too long.`)
    .transform(blankToNull)
    .refine((v) => v === null || isHttpsLink(v), `${label} must be an https:// link.`);

/** A build-round submission. Blank fields clear the value; the repository link is stored normalised. */
export const submissionSchema = z.object({
  repoUrl: z
    .string()
    .trim()
    .max(300, "That repository link is too long.")
    .transform(blankToNull)
    .refine((v) => v === null || parseGitHubRepo(v) !== null, "Use a public GitHub repository link, like https://github.com/team/project.")
    .transform((v) => (v ? repoUrl(parseGitHubRepo(v)!) : null)),
  liveDemoUrl: link("The demo link"),
  deckUrl: link("The deck link"),
  videoUrl: link("The video link"),
  notes: z.string().trim().max(2000, "Notes for the judges can be up to 2,000 characters.").transform(blankToNull),
});

export type SubmissionInput = z.input<typeof submissionSchema>;
export type SubmissionFields = z.output<typeof submissionSchema>;
