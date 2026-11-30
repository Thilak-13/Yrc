import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarClock, EyeOff } from "lucide-react";
import { z } from "zod";
import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth-guard";
import { formatISTDateTime } from "@/lib/event-format";
import { getRoundQueue } from "@/lib/judging/judging";
import { judgingOpen } from "@/lib/judging/rules";
import { formatScore } from "@/lib/judging/scoring";
import { JUDGE_ROLES, normaliseRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Judging queue" };

const FILTERS = [
  { key: "todo", label: "To score" },
  { key: "done", label: "Scored" },
  { key: "all", label: "All" },
] as const;

/** Request-time loader (not a component), so reading the clock here is fine. */
async function loadQueue(roundId: string, judgeId: string) {
  const q = await getRoundQueue(roundId, judgeId);
  return q ? { ...q, open: judgingOpen(q.round, new Date()) } : null;
}

async function Queue(props: PageProps<"/judge/[roundId]">) {
  const { roundId } = await props.params;
  const { show } = await props.searchParams;
  if (!z.uuid().safeParse(roundId).success) notFound();
  const session = await requireRole(JUDGE_ROLES);
  const canScore = ["JUDGE", "ADMIN"].includes(normaliseRole(session.user.role));
  const q = await loadQueue(roundId, session.user.id);
  if (!q) notFound();

  const scored = q.entries.filter((e) => e.myTotal !== null).length;
  const filter = FILTERS.find((f) => f.key === show)?.key ?? (canScore && scored < q.entries.length ? "todo" : "all");
  const shown = q.entries.filter((e) => (filter === "todo" ? e.myTotal === null : filter === "done" ? e.myTotal !== null : true));
  const firstTodo = q.entries.find((e) => e.myTotal === null);

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/judge" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> All rounds
          </Link>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-yrc-ink">{q.round.name}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {q.trackName}
            {q.round.isBlindJudging && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold">
                <EyeOff className="size-3" aria-hidden /> Blind
              </span>
            )}
          </p>
        </div>
        {q.open && canScore && firstTodo && (
          <Link href={`/judge/${roundId}/${firstTodo.teamCode}`} className={cn(buttonVariants({ size: "lg" }), "h-11 gap-1.5 rounded-xl px-5 font-bold")} data-testid="start-scoring">
            {scored ? "Next unscored entry" : "Start with the first entry"} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>

      {!q.open ? (
        <section className="card-premium flex items-start gap-3 p-6" data-testid="queue-locked">
          <CalendarClock className="mt-0.5 size-5 text-yrc-crimson" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Submissions are still open until {formatISTDateTime(q.round.closesAt)} IST. Entries appear here for judging the moment the round closes.
          </p>
        </section>
      ) : (
        <section className="card-premium overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-black/5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            {canScore ? (
              <div className="min-w-48 flex-1">
                <p className="text-sm font-bold text-yrc-ink" data-testid="queue-progress">
                  {scored} of {q.entries.length} scored
                </p>
                <div className="mt-1.5 h-2 max-w-sm overflow-hidden rounded-full bg-secondary" aria-hidden>
                  <div className="h-full rounded-full bg-gradient-to-r from-yrc-crimson to-yrc-maroon" style={{ width: `${q.entries.length ? (scored / q.entries.length) * 100 : 0}%` }} />
                </div>
              </div>
            ) : (
              <p className="text-sm font-bold text-yrc-ink">{q.entries.length} entries</p>
            )}
            {canScore && (
              <nav className="flex gap-1 rounded-xl bg-secondary p-1" aria-label="Filter entries">
                {FILTERS.map((f) => {
                  const n = f.key === "todo" ? q.entries.length - scored : f.key === "done" ? scored : q.entries.length;
                  return (
                    <Link
                      key={f.key}
                      href={`/judge/${roundId}?show=${f.key}`}
                      aria-current={filter === f.key ? "page" : undefined}
                      className={cn("rounded-lg px-3 py-1.5 text-xs font-bold", filter === f.key ? "bg-white text-yrc-maroon shadow-xs" : "text-muted-foreground hover:text-foreground")}
                    >
                      {f.label} <span className="tabular-nums opacity-70">{n}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">{filter === "todo" ? "Everything here is scored. Nice work!" : "No entries to show."}</p>
          ) : (
            <ul className="divide-y divide-black/5" data-testid="queue">
              {shown.map((e) => (
                <li key={e.teamId}>
                  <Link href={`/judge/${roundId}/${e.teamCode}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-secondary/40">
                    <span className="hidden w-24 shrink-0 font-mono text-sm font-bold text-yrc-crimson sm:block">{e.teamCode}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-xs font-bold text-yrc-crimson sm:hidden">{e.teamCode}</span>
                      <span className="block truncate text-sm font-semibold text-yrc-ink">{e.teamName ?? (e.problem ? e.problem.title : "Entry")}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {e.problem ? `${e.problem.code} · ${e.problem.title}` : "No problem statement"}
                        {e.submittedAt && ` · submitted ${formatISTDateTime(e.submittedAt)}`}
                      </span>
                    </span>
                    {canScore &&
                      (e.myTotal === null ? (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">To score</span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-black tabular-nums text-emerald-800 ring-1 ring-emerald-200" data-testid="my-score">
                          {formatScore(e.myTotal)}
                        </span>
                      ))}
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default function QueuePage(props: PageProps<"/judge/[roundId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Queue {...props} />
    </Suspense>
  );
}
