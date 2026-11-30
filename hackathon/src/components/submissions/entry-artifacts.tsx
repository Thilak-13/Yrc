import { ExternalLink, FileArchive, Film, FolderGit2, Globe, MessageSquareText, Presentation } from "lucide-react";
import type { RepoCheckStatus } from "@/lib/submissions/github";
import { RepoStatus } from "./repo-status";

export type EntryLinks = {
  repoUrl: string | null;
  repoCheckStatus: RepoCheckStatus | null;
  verifiedCommitSha: string | null;
  verifiedCommitAt: Date | null;
  liveDemoUrl: string | null;
  deckUrl: string | null;
  deckView: string | null;
  videoUrl: string | null;
  videoView: string | null;
  codeView: string | null;
  notes: string | null;
};

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function Item({ icon: Icon, label, children }: { icon: typeof Film; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-yrc-maroon">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm">{children}</div>
      </div>
    </li>
  );
}

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 font-semibold text-yrc-crimson hover:underline">
      <span className="truncate">{children}</span>
      <ExternalLink className="size-3 shrink-0" aria-hidden />
    </a>
  );
}

/** A read-only list of what a team submitted (closed rounds, and the judges' view). */
export function EntryArtifacts({ entry }: { entry: EntryLinks }) {
  return (
    <ul className="divide-y divide-black/5" data-testid="entry-artifacts">
      {entry.repoUrl && (
        <Item icon={FolderGit2} label="Repository">
          <Out href={entry.repoUrl}>{entry.repoUrl.replace("https://github.com/", "github.com/")}</Out>
          <RepoStatus repoUrl={entry.repoUrl} status={entry.repoCheckStatus} sha={entry.verifiedCommitSha} committedAt={entry.verifiedCommitAt} className="mt-1.5" />
        </Item>
      )}
      {entry.liveDemoUrl && (
        <Item icon={Globe} label="Live demo">
          <Out href={entry.liveDemoUrl}>{host(entry.liveDemoUrl)}</Out>
        </Item>
      )}
      {(entry.deckView || entry.deckUrl) && (
        <Item icon={Presentation} label="Pitch deck">
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {entry.deckView && <Out href={entry.deckView}>Uploaded PDF</Out>}
            {entry.deckUrl && <Out href={entry.deckUrl}>{host(entry.deckUrl)}</Out>}
          </span>
        </Item>
      )}
      {(entry.videoView || entry.videoUrl) && (
        <Item icon={Film} label="Demo video">
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {entry.videoView && <Out href={entry.videoView}>Uploaded video</Out>}
            {entry.videoUrl && <Out href={entry.videoUrl}>{host(entry.videoUrl)}</Out>}
          </span>
        </Item>
      )}
      {entry.codeView && (
        <Item icon={FileArchive} label="Code archive">
          <Out href={entry.codeView}>Download ZIP</Out>
        </Item>
      )}
      {entry.notes && (
        <Item icon={MessageSquareText} label="Notes for the judges">
          <p className="whitespace-pre-line text-muted-foreground">{entry.notes}</p>
        </Item>
      )}
    </ul>
  );
}
