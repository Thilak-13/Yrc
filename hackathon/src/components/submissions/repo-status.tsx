import { CircleCheck, CircleX, Clock, ExternalLink, TriangleAlert } from "lucide-react";
import { formatISTDateTime } from "@/lib/event-format";
import { commitTreeUrl, REPO_STATUS_LABEL, type RepoCheckStatus } from "@/lib/submissions/github";
import { cn } from "@/lib/utils";

const STYLE: Record<RepoCheckStatus | "PENDING", { icon: typeof Clock; className: string }> = {
  FOUND: { icon: CircleCheck, className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  VERIFIED: { icon: CircleCheck, className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  LATE_COMMITS: { icon: TriangleAlert, className: "bg-amber-50 text-amber-900 ring-amber-200" },
  NOT_FOUND: { icon: CircleX, className: "bg-red-50 text-red-800 ring-red-200" },
  UNREACHABLE: { icon: Clock, className: "bg-muted text-muted-foreground ring-black/5" },
  PENDING: { icon: Clock, className: "bg-muted text-muted-foreground ring-black/5" },
};

/** The GitHub check for a submission, with a link to the code exactly as it stood at the freeze. */
export function RepoStatus({
  repoUrl,
  status,
  sha,
  committedAt,
  className,
}: {
  repoUrl: string;
  status: RepoCheckStatus | null;
  sha?: string | null;
  committedAt?: Date | null;
  className?: string;
}) {
  const key = status ?? "PENDING";
  const { icon: Icon, className: tone } = STYLE[key];
  const label = status ? REPO_STATUS_LABEL[status] : "Checking the repository…";
  return (
    <div className={cn("flex flex-wrap items-center gap-2 text-xs", className)} data-testid="repo-status" data-status={key}>
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ring-1", tone)}>
        <Icon className="size-3.5" aria-hidden /> {label}
      </span>
      {sha && (
        <a href={commitTreeUrl(repoUrl, sha)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono font-semibold text-yrc-crimson hover:underline">
          {sha.slice(0, 7)}
          {committedAt && <span className="font-sans font-normal text-muted-foreground">· {formatISTDateTime(committedAt)}</span>}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      )}
      {status === "NOT_FOUND" && <span className="text-muted-foreground">Make sure the repository is public.</span>}
    </div>
  );
}
