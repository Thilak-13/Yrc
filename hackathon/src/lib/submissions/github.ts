/**
 * GitHub repository checks for build rounds. During the window we only confirm the repository is
 * public. Soon after the round closes we record the default branch's head commit: judges then
 * review the code exactly as it stood at the freeze, and a head commit dated after the cut-off
 * is flagged. (Commit dates can be set by the author, so the recorded SHA is what really counts.)
 */

export type RepoRef = { owner: string; repo: string };
export type RepoCheckStatus = "FOUND" | "VERIFIED" | "LATE_COMMITS" | "NOT_FOUND" | "UNREACHABLE";
export type RepoCheck = { status: RepoCheckStatus; sha?: string; committedAt?: Date };

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

/** Accepts github.com repository links (with or without .git, a branch path or a trailing slash). */
export function parseGitHubRepo(input: string): RepoRef | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || !["github.com", "www.github.com"].includes(url.hostname.toLowerCase())) return null;
  const [owner, rawRepo] = url.pathname.split("/").filter(Boolean);
  const repo = rawRepo?.replace(/\.git$/i, "");
  if (!owner || !repo || !OWNER.test(owner) || !REPO.test(repo) || repo === "." || repo === "..") return null;
  return { owner, repo };
}

export const repoUrl = (r: RepoRef) => `https://github.com/${r.owner}/${r.repo}`;
export const commitTreeUrl = (repo: string, sha: string) => `${repo}/tree/${sha}`;

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Checks the default branch's head commit. Never throws: network trouble is UNREACHABLE (retried later). */
export async function checkRepo(
  ref: RepoRef,
  opts: { freezeAt: Date; now: Date; token?: string; fetchImpl?: FetchLike },
): Promise<RepoCheck> {
  const doFetch = opts.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "yrc-hackathon-platform",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let res: Response;
  try {
    res = await doFetch(`https://api.github.com/repos/${ref.owner}/${ref.repo}/commits?per_page=1`, {
      headers,
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return { status: "UNREACHABLE" };
  }
  // 404: missing or private. 409: the repository has no commits yet.
  if (res.status === 404 || res.status === 409) return { status: "NOT_FOUND" };
  if (!res.ok) return { status: "UNREACHABLE" }; // rate limits (403/429) and outages
  let head: { sha?: string; commit?: { committer?: { date?: string }; author?: { date?: string } } } | undefined;
  try {
    head = ((await res.json()) as (typeof head)[])[0];
  } catch {
    return { status: "UNREACHABLE" };
  }
  const date = head?.commit?.committer?.date ?? head?.commit?.author?.date;
  if (!head?.sha || !date) return { status: "NOT_FOUND" };
  const committedAt = new Date(date);
  if (opts.now < opts.freezeAt) return { status: "FOUND", sha: head.sha, committedAt };
  return { status: committedAt > opts.freezeAt ? "LATE_COMMITS" : "VERIFIED", sha: head.sha, committedAt };
}

export const REPO_STATUS_LABEL: Record<RepoCheckStatus, string> = {
  FOUND: "Repository found",
  VERIFIED: "Verified at code freeze",
  LATE_COMMITS: "Commits after the freeze",
  NOT_FOUND: "Not found or private",
  UNREACHABLE: "Not checked yet",
};
