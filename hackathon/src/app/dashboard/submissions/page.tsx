import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarClock, Check, FileText, Lock, PartyPopper } from "lucide-react";
import { PageSkeleton } from "@/components/page-skeleton";
import { EntryArtifacts } from "@/components/submissions/entry-artifacts";
import { RoundClock } from "@/components/submissions/round-clock";
import { ShowcaseConsent } from "@/components/submissions/showcase-consent";
import { SubmissionForm } from "@/components/submissions/submission-form";
import { buttonVariants } from "@/components/ui/button";
import { formatISTDateTime, formatISTWindow } from "@/lib/event-format";
import { getUserAndTeam } from "@/lib/session-user";
import { storageEnabled } from "@/lib/storage";
import { viewUrls } from "@/lib/submissions/files";
import { getTeamRounds, type TeamRound } from "@/lib/submissions/submissions";
import type { TeamWithMembers } from "@/lib/teams/queries";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Submissions" };

/** Request-time loader (not a component), so reading the clock here is fine. */
async function loadRounds(team: TeamWithMembers) {
  const now = new Date();
  const rounds = await getTeamRounds(team, now);
  const views = await Promise.all(rounds.map((r) => (r.submission ? viewUrls(r.submission.files, `${team.teamCode}-round-${r.orderIndex}`) : null)));
  return { rounds, views, storage: storageEnabled(), now: now.getTime() };
}

const WEEK = 7 * 86_400_000;

function PhaseChip({ round, now }: { round: TeamRound; now: number }) {
  if (round.phase === "OPEN") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-yrc-maroon px-3 py-1 text-xs font-bold text-white" data-testid="phase-chip">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-yrc-gold opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-yrc-gold" />
        </span>
        Open · <RoundClock target={round.closesAt.getTime()} serverNow={now} prefix="closes in" done="closing…" />
      </span>
    );
  }
  if (round.phase === "UPCOMING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground ring-1 ring-black/5" data-testid="phase-chip">
        <CalendarClock className="size-3.5" aria-hidden />
        {round.opensAt.getTime() - now < WEEK ? <RoundClock target={round.opensAt.getTime()} serverNow={now} prefix="Opens in" done="opening…" /> : `Opens ${formatISTDateTime(round.opensAt)}`}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground" data-testid="phase-chip">
      <Lock className="size-3" aria-hidden /> Closed
    </span>
  );
}

function OutcomeChip({ outcome }: { outcome: TeamRound["outcome"] }) {
  if (outcome === "PENDING") return null;
  return outcome === "ADVANCED" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-200" data-testid="outcome">
      <Check className="size-3.5" aria-hidden /> Shortlisted
    </span>
  ) : (
    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground" data-testid="outcome">
      Not shortlisted
    </span>
  );
}

function Rubric({ round }: { round: TeamRound }) {
  const total = round.rubric.reduce((s, c) => s + c.weight, 0) || 1;
  return (
    <footer className="flex flex-wrap items-center gap-2 border-t border-black/5 bg-secondary/30 px-5 py-3 text-xs">
      <span className="font-bold text-muted-foreground">Judged on</span>
      {round.rubric.map((c) => (
        <span key={c.key} className="rounded-full bg-white px-2.5 py-1 font-semibold text-yrc-ink ring-1 ring-black/5">
          {c.label} <span className="text-muted-foreground">{Math.round((c.weight / total) * 100)}%</span>
        </span>
      ))}
    </footer>
  );
}

async function SubmissionsContent() {
  const { user, team } = await getUserAndTeam();
  if (!team) redirect("/dashboard");
  if (team.paymentStatus !== "PAID") {
    return (
      <section className="card-premium hairline-top flex items-start gap-4 p-6" data-testid="submissions-locked">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-yrc-gold/25 text-yrc-maroon">
          <Lock className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-extrabold text-yrc-ink">Submissions open once your team has paid</h2>
          <p className="text-sm text-muted-foreground">Finish registration from your dashboard, then every round appears here.</p>
          <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "mt-4 h-11 rounded-xl px-5 font-bold")}>
            Back to my team
          </Link>
        </div>
      </section>
    );
  }

  const { rounds, views, storage, now } = await loadRounds(team);
  const isLeader = team.leaderId === user.id;
  const lead = team.members.find((m) => m.isLeader)?.fullName ?? "Your team lead";
  const actionable = rounds.find((r) => r.phase === "OPEN" && !r.blocker && !(r.isAbstract && r.entered));
  const upcoming = rounds.find((r) => r.phase === "UPCOMING" && !r.blocker);

  return (
    <div className="grid gap-6">
      {actionable ? (
        <section className="bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink p-6 text-white shadow-premium-lg sm:p-8" data-testid="round-hero">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-yrc-gold/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">Open now</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{actionable.name}</h2>
              <p className="mt-2 text-white/80">
                {actionable.entered ? "Your entry is saved. Keep improving it until the deadline." : "Submit before the deadline. Everyone on your team can add to the entry."}
              </p>
              <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
                <RoundClock target={actionable.closesAt.getTime()} serverNow={now} prefix="Closes in" done="Closing…" />
                <span className="font-normal text-white/70">· {formatISTDateTime(actionable.closesAt)} IST</span>
              </p>
            </div>
            <a href={`#round-${actionable.orderIndex}`} className="btn-gold-premium btn-shine inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl px-6 text-base font-black">
              {actionable.isAbstract ? "Go to Round 1" : actionable.entered ? "Update your entry" : "Start your entry"} <ArrowRight className="size-5" aria-hidden />
            </a>
          </div>
        </section>
      ) : upcoming ? (
        <section className="card-premium hairline-top flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between" data-testid="round-hero">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-yrc-crimson">Up next</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-yrc-ink">{upcoming.name}</h2>
            <p className="text-sm text-muted-foreground">{formatISTWindow(upcoming.opensAt, upcoming.closesAt)}</p>
          </div>
          <p className="rounded-2xl bg-secondary px-4 py-3 text-center text-lg font-extrabold text-yrc-maroon">
            <RoundClock target={upcoming.opensAt.getTime()} serverNow={now} prefix="Opens in" done="Opening…" />
          </p>
        </section>
      ) : (
        <section className="card-premium hairline-top flex items-start gap-4 p-6" data-testid="round-hero">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-yrc-gold/30 text-yrc-maroon">
            <PartyPopper className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-yrc-ink">{rounds.length ? "Every round has closed" : "Rounds will appear here"}</h2>
            <p className="text-sm text-muted-foreground">{rounds.length ? "Thank you for building with us. Results appear on each round as they're published." : "The organisers haven't set up the rounds yet."}</p>
          </div>
        </section>
      )}

      <ol className="grid gap-5" data-testid="rounds">
        {rounds.map((r, i) => {
          const v = views[i];
          const s = r.submission;
          const done = r.entered && r.phase === "CLOSED";
          return (
            <li key={r.id} id={`round-${r.orderIndex}`} className="scroll-mt-24">
              <section
                className={cn("card-premium overflow-hidden", r === actionable && "ring-2 ring-yrc-gold/70")}
                data-testid="round-card"
                data-phase={r.phase}
                data-round={r.orderIndex}
              >
                <header className="flex flex-col gap-3 border-b border-black/5 bg-gradient-to-r from-white to-secondary/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-full text-sm font-black",
                        done ? "bg-emerald-600 text-white" : r.phase === "OPEN" ? "bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white" : "bg-white text-yrc-maroon ring-1 ring-black/10",
                      )}
                      aria-hidden
                    >
                      {done ? <Check className="size-5" /> : r.orderIndex}
                    </span>
                    <div>
                      <h3 className="font-extrabold tracking-tight text-yrc-ink">{r.name}</h3>
                      <p className="text-xs text-muted-foreground">{formatISTWindow(r.opensAt, r.closesAt)}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <PhaseChip round={r} now={now} />
                    <OutcomeChip outcome={r.outcome} />
                  </div>
                </header>

                <div className="p-5">
                  {r.isAbstract ? (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-3">
                        <FileText className="mt-0.5 size-5 shrink-0 text-yrc-crimson" aria-hidden />
                        <p className="text-sm text-muted-foreground">
                          {r.entered
                            ? "Your idea abstract is in. It's your team's Round 1 entry."
                            : r.phase === "CLOSED"
                              ? "No abstract was submitted for this round."
                              : isLeader
                                ? "Your idea abstract is your Round 1 entry. Write it, then lock it in before the deadline."
                                : `Your idea abstract is your Round 1 entry. ${lead} submits it for the team.`}
                        </p>
                      </div>
                      {(r.entered || r.phase === "OPEN") && (
                        <Link href="/dashboard/abstract" className={cn(buttonVariants({ variant: r.entered ? "outline" : "default", size: "lg" }), "h-10 shrink-0 gap-1.5 rounded-xl font-bold")}>
                          {r.entered ? "Read the abstract" : isLeader ? "Write the abstract" : "Read the draft"} <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      )}
                    </div>
                  ) : r.phase === "OPEN" && !r.blocker ? (
                    <SubmissionForm
                      roundId={r.id}
                      closesLabel={`${formatISTDateTime(r.closesAt)} IST`}
                      storage={storage}
                      initial={{
                        repoUrl: s?.repoUrl ?? "",
                        liveDemoUrl: s?.liveDemoUrl ?? "",
                        deckUrl: s?.deckUrl ?? "",
                        videoUrl: s?.videoUrl ?? "",
                        notes: s?.notes ?? "",
                      }}
                      files={{
                        deck: s?.files.deck ? { viewUrl: v?.deck ?? null } : null,
                        video: s?.files.video ? { viewUrl: v?.video ?? null } : null,
                        code: s?.files.code ? { viewUrl: v?.code ?? null } : null,
                      }}
                      repo={s?.repoUrl ? { url: s.repoUrl, status: s.repoCheckStatus, sha: s.verifiedCommitSha, committedAt: s.verifiedCommitAt } : null}
                      saved={s ? { at: s.savedAt, by: s.savedBy } : null}
                    />
                  ) : r.blocker && r.phase !== "CLOSED" ? (
                    <p className="flex items-start gap-2 text-sm text-muted-foreground" data-testid="round-blocker">
                      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> {r.blocker}
                    </p>
                  ) : r.phase === "UPCOMING" ? (
                    <p className="text-sm text-muted-foreground">
                      Opens {formatISTDateTime(r.opensAt)} IST. Keep your repository public and your demo handy. Here&apos;s what the judges look for:
                    </p>
                  ) : s && r.entered ? (
                    <div className="grid gap-3">
                      <EntryArtifacts
                        entry={{
                          repoUrl: s.repoUrl,
                          repoCheckStatus: s.repoCheckStatus,
                          verifiedCommitSha: s.verifiedCommitSha,
                          verifiedCommitAt: s.verifiedCommitAt,
                          liveDemoUrl: s.liveDemoUrl,
                          deckUrl: s.deckUrl,
                          deckView: v?.deck ?? null,
                          videoUrl: s.videoUrl,
                          videoView: v?.video ?? null,
                          codeView: v?.code ?? null,
                          notes: s.notes,
                        }}
                      />
                      <p className="text-xs text-muted-foreground">
                        Last saved {formatISTDateTime(s.savedAt)} IST{s.savedBy ? ` by ${s.savedBy}` : ""}.
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No entry was submitted for this round.</p>
                  )}
                </div>
                {r.rubric.length > 0 && <Rubric round={r} />}
              </section>
            </li>
          );
        })}
      </ol>

      {rounds.length > 0 && <ShowcaseConsent initial={team.showcaseConsent} isLeader={isLeader} leadName={lead} />}
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary (Cache Components).
export default function SubmissionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SubmissionsContent />
    </Suspense>
  );
}
