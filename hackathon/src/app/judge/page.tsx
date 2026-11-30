import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CircleCheck, Eye, EyeOff, Gavel, Info } from "lucide-react";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth-guard";
import { formatISTDateTime, formatISTWindow } from "@/lib/event-format";
import { getJudgeRounds, type JudgeRound } from "@/lib/judging/judging";
import { certificatesForUser } from "@/lib/results/certificates";
import { CertificatesCard } from "@/components/results/certificates-card";
import { firstName } from "@/lib/names";
import { JUDGE_ROLES, normaliseRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

/** Request-time loader (not a component), so reading the clock here is fine. */
async function loadJudgeHome(judgeId: string) {
  return Promise.all([getJudgeRounds(judgeId, new Date()), certificatesForUser(judgeId)]);
}

function RoundCard({ round, canScore }: { round: JudgeRound; canScore: boolean }) {
  const all = round.entries > 0 && round.scoredByMe === round.entries;
  const pct = round.entries ? Math.round((round.scoredByMe / round.entries) * 100) : 0;
  return (
    <section className={cn("card-premium flex flex-col gap-4 p-5", round.judgingOpen && round.entries > 0 && "hairline-top")} data-testid="judge-round" data-open={round.judgingOpen}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-extrabold tracking-tight text-yrc-ink">{round.name}</h3>
          <p className="text-xs text-muted-foreground">{formatISTWindow(round.opensAt, round.closesAt)}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-muted-foreground" title={round.isBlind ? "Team names and people are hidden" : "Team names are shown"}>
          {round.isBlind ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />} {round.isBlind ? "Blind" : "Names shown"}
        </span>
      </div>

      {round.judgingOpen ? (
        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-bold text-yrc-ink">{round.entries === 0 ? "No entries" : canScore ? `${round.scoredByMe} of ${round.entries} scored` : `${round.entries} entries`}</span>
            {round.shortlistedAt && <span className="text-xs font-semibold text-emerald-700">Shortlist published</span>}
          </div>
          {canScore && round.entries > 0 && (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" aria-hidden>
              <div className={cn("h-full rounded-full transition-[width]", all ? "bg-emerald-500" : "bg-gradient-to-r from-yrc-crimson to-yrc-maroon")} style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      ) : (
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock className="size-4" aria-hidden /> Judging opens {formatISTDateTime(round.closesAt)} IST
        </p>
      )}

      {round.judgingOpen && round.entries > 0 && (
        <Link
          href={`/judge/${round.id}`}
          className={cn(buttonVariants({ variant: all || !canScore ? "outline" : "default", size: "lg" }), "mt-auto h-10 gap-1.5 rounded-xl font-bold")}
        >
          {!canScore ? "Read the entries" : all ? (
            <>
              <CircleCheck className="size-4" aria-hidden /> Review your scores
            </>
          ) : round.scoredByMe ? (
            "Continue judging"
          ) : (
            "Start judging"
          )}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </section>
  );
}

async function JudgeHome() {
  const session = await requireRole(JUDGE_ROLES);
  const role = normaliseRole(session.user.role);
  const canScore = role === "JUDGE" || role === "ADMIN";
  const [rounds, certs] = await loadJudgeHome(session.user.id);
  const open = rounds.filter((r) => r.judgingOpen && r.entries > 0);
  const left = open.reduce((n, r) => n + (r.entries - r.scoredByMe), 0);
  const tracks = [...new Set(rounds.map((r) => r.trackName))];
  const greetName = firstName(session.user.name || session.user.email);

  return (
    <div className="grid gap-6">
      <section className="bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink p-6 text-white shadow-premium-lg sm:p-8" data-testid="judge-hero">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-yrc-gold/20 blur-3xl" />
        <div className="relative flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-yrc-gold ring-1 ring-white/15">
            <Gavel className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">{canScore ? "Judging" : "Mentoring"}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome, {greetName}</h2>
            <p className="mt-2 max-w-2xl text-white/80">
              {!canScore
                ? "You can read every entry once its round closes. Scoring is for judges."
                : open.length === 0
                  ? "Nothing to score yet. Each round opens for judging the moment its submissions close."
                  : left === 0
                    ? "You've scored every open entry. Thank you!"
                    : `${left} ${left === 1 ? "entry is" : "entries are"} waiting for your score.`}
            </p>
          </div>
        </div>
      </section>

      <p className="flex items-start gap-2 rounded-2xl bg-white/70 px-4 py-3 text-sm text-muted-foreground ring-1 ring-black/5">
        <Info className="mt-0.5 size-4 shrink-0 text-yrc-crimson" aria-hidden />
        In blind rounds you see a team code, its problem statement and its work, never names or colleges. Score each criterion on the rubric; the
        weighted total is worked out for you, and organisers can correct for harsh or generous marking when shortlisting.
      </p>

      <CertificatesCard certs={certs} />

      {tracks.map((track) => (
        <section key={track} className="grid gap-3" aria-labelledby={`track-${track}`}>
          <h2 id={`track-${track}`} className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">
            {track}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {rounds
              .filter((r) => r.trackName === track)
              .map((r) => (
                <RoundCard key={r.id} round={r} canScore={canScore} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function JudgePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JudgeHome />
    </Suspense>
  );
}
