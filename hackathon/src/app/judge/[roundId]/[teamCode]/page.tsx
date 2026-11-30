import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink, EyeOff, Users } from "lucide-react";
import { z } from "zod";
import { PageSkeleton } from "@/components/page-skeleton";
import { Scorepad } from "@/components/judging/scorepad";
import { EntryArtifacts } from "@/components/submissions/entry-artifacts";
import { AbstractView } from "@/lib/abstract/render";
import { requireRole } from "@/lib/auth-guard";
import { formatISTDateTime } from "@/lib/event-format";
import { getEntryForJudge } from "@/lib/judging/judging";
import { judgingOpen } from "@/lib/judging/rules";
import { JUDGE_ROLES, normaliseRole } from "@/lib/roles";
import { youtubeId } from "@/lib/submissions/embed";
import { viewUrls } from "@/lib/submissions/files";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export async function generateMetadata(props: PageProps<"/judge/[roundId]/[teamCode]">): Promise<Metadata> {
  const { teamCode } = await props.params;
  return { title: `Score ${teamCode}` };
}

/** Request-time loader (not a component), so reading the clock here is fine. */
async function loadEntry(roundId: string, teamCode: string, judgeId: string) {
  const e = await getEntryForJudge(roundId, teamCode, judgeId);
  if (!e) return null;
  const files = e.submission
    ? await viewUrls({ deck: e.submission.deckPdfKey, video: e.submission.videoKey, code: e.submission.codeZipKey }, `${e.entry.teamCode}-round-${e.round.orderIndex}`)
    : null;
  return { ...e, files, open: judgingOpen(e.round, new Date()) };
}

const navLink = "inline-flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-semibold ring-1 ring-black/10 bg-white hover:bg-secondary";

async function Entry(props: PageProps<"/judge/[roundId]/[teamCode]">) {
  const { roundId, teamCode } = await props.params;
  if (!z.uuid().safeParse(roundId).success || !/^[A-Z0-9-]{3,24}$/.test(teamCode)) notFound();
  const session = await requireRole(JUDGE_ROLES);
  const canScore = ["JUDGE", "ADMIN"].includes(normaliseRole(session.user.role));
  const e = await loadEntry(roundId, teamCode, session.user.id);
  if (!e) notFound();
  const s = e.submission;
  const yt = youtubeId(s?.videoUrl ?? null);
  const locked = !canScore ? "Mentors can read entries. Scoring is for judges." : !e.open ? `Scoring opens when submissions close (${formatISTDateTime(e.round.closesAt)} IST).` : null;

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/judge" className="font-semibold hover:text-foreground">
            Judging
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/judge/${roundId}`} className="font-semibold hover:text-foreground">
            {e.round.name}
          </Link>
          <span aria-hidden>/</span>
          <span className="font-mono font-bold text-yrc-crimson">{e.entry.teamCode}</span>
        </nav>
        <div className="flex items-center gap-2">
          {e.prevCode ? (
            <Link href={`/judge/${roundId}/${e.prevCode}`} className={navLink} aria-label="Previous entry">
              <ArrowLeft className="size-4" aria-hidden /> Previous
            </Link>
          ) : (
            <span className={cn(navLink, "pointer-events-none opacity-40")} aria-hidden>
              <ArrowLeft className="size-4" /> Previous
            </span>
          )}
          <span className="px-1 text-sm font-semibold tabular-nums text-muted-foreground" data-testid="position">
            {e.position} of {e.total}
          </span>
          {e.nextCode ? (
            <Link href={`/judge/${roundId}/${e.nextCode}`} className={navLink} aria-label="Next entry">
              Next <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <span className={cn(navLink, "pointer-events-none opacity-40")} aria-hidden>
              Next <ArrowRight className="size-4" />
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
        <div className="grid min-w-0 gap-5">
          <section className="card-premium hairline-top p-5 sm:p-6" data-testid="entry">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-2xl font-black tracking-wider text-yrc-ink">{e.entry.teamCode}</p>
                {e.entry.teamName && <p className="text-lg font-bold text-yrc-ink">{e.entry.teamName}</p>}
                <p className="mt-1 text-sm text-muted-foreground">
                  {e.entry.problem ? (
                    <>
                      <span className="font-semibold text-yrc-crimson">{e.entry.problem.code}</span> · {e.entry.problem.title}
                    </>
                  ) : (
                    "No problem statement chosen"
                  )}{" "}
                  · {e.trackName}
                </p>
              </div>
              {e.round.isBlindJudging ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-muted-foreground" data-testid="blind-badge">
                  <EyeOff className="size-3.5" aria-hidden /> Blind round: names hidden
                </span>
              ) : (
                e.people && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                    <Users className="size-3.5" aria-hidden /> {e.people.length} {e.people.length === 1 ? "member" : "members"}
                  </span>
                )
              )}
            </div>
            {e.people && e.people.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {e.people.map((p) => (
                  <li key={p.fullName} className="rounded-full bg-secondary/60 px-3 py-1 text-xs font-semibold text-yrc-ink">
                    {p.fullName}
                    {p.institution && <span className="font-normal text-muted-foreground"> · {p.institution}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {e.abstract !== null ? (
            <section className="card-premium p-5 sm:p-6" aria-labelledby="abstract-title">
              <h2 id="abstract-title" className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">
                Idea abstract
              </h2>
              <AbstractView text={e.abstract} className="prose-abstract mt-3 grid gap-3 text-[15px] leading-relaxed text-yrc-ink [&_li]:ml-5 [&_li]:list-disc" />
            </section>
          ) : (
            s && (
              <>
                {(e.files?.deck || e.files?.video || yt) && (
                  <section className="card-premium grid gap-4 p-5 sm:p-6" aria-label="Deck and demo">
                    {e.files?.deck && (
                      <div className="grid gap-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-bold text-yrc-ink">Pitch deck</span>
                          <a href={e.files.deck} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-yrc-crimson hover:underline">
                            Open in a new tab <ExternalLink className="size-3.5" aria-hidden />
                          </a>
                        </div>
                        <iframe src={e.files.deck} title={`${e.entry.teamCode} pitch deck`} className="h-[70vh] w-full rounded-xl bg-secondary ring-1 ring-black/5" data-testid="deck-viewer" />
                      </div>
                    )}
                    {e.files?.video && (
                      <video src={e.files.video} controls preload="metadata" className="w-full rounded-xl bg-black" data-testid="video-player">
                        <track kind="captions" />
                      </video>
                    )}
                    {!e.files?.video && yt && (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${yt}`}
                        title={`${e.entry.teamCode} demo video`}
                        className="aspect-video w-full rounded-xl bg-black"
                        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    )}
                  </section>
                )}
                <section className="card-premium p-5 sm:p-6" aria-labelledby="work-title">
                  <h2 id="work-title" className="mb-4 text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">
                    The entry
                  </h2>
                  <EntryArtifacts
                    entry={{
                      repoUrl: s.repoUrl,
                      repoCheckStatus: s.repoCheckStatus,
                      verifiedCommitSha: s.verifiedCommitSha,
                      verifiedCommitAt: s.verifiedCommitAt,
                      liveDemoUrl: s.liveDemoUrl,
                      deckUrl: s.deckUrl,
                      deckView: e.files?.deck ?? null,
                      videoUrl: s.videoUrl,
                      videoView: e.files?.video ?? null,
                      codeView: e.files?.code ?? null,
                      notes: s.notes,
                    }}
                  />
                  <p className="mt-4 text-xs text-muted-foreground">Last changed {formatISTDateTime(s.submittedAt)} IST, before the round closed.</p>
                </section>
              </>
            )
          )}
        </div>

        <div className="lg:sticky lg:top-24">
          <Scorepad
            key={`${roundId}-${e.entry.teamCode}`}
            roundId={roundId}
            teamCode={e.entry.teamCode}
            rubric={e.round.rubricJson}
            initial={e.mine ? { scores: e.mine.scores, feedback: e.mine.feedback, savedAt: e.mine.savedAt } : null}
            locked={locked}
            nextHref={e.nextUnscoredCode ? `/judge/${roundId}/${e.nextUnscoredCode}` : null}
            queueHref={`/judge/${roundId}`}
          />
          {canScore && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {e.scoredCount} of {e.total} scored in this round
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EntryPage(props: PageProps<"/judge/[roundId]/[teamCode]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Entry {...props} />
    </Suspense>
  );
}
