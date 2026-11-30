import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Check, Download } from "lucide-react";
import { ShortlistPanel, type PanelRow } from "@/components/admin/shortlist-panel";
import { AdminSkeleton } from "@/components/page-skeleton";
import { formatISTDateTime, formatISTWindow } from "@/lib/event-format";
import { stageRank } from "@/lib/judging/rules";
import { getRoundStandings, listRounds, STAGE_LABEL } from "@/lib/judging/shortlist";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shortlist" };

/** Request-time loader (not a component), so reading the clock here is fine. */
async function load(roundParam: string | undefined) {
  await connection(); // standings are live: always render at request time
  const now = new Date();
  const list = await listRounds();
  const closed = list.filter((r) => r.closesAt <= now).sort((a, b) => b.closesAt.getTime() - a.closesAt.getTime());
  const selected = list.find((r) => r.id === roundParam) ?? closed[0] ?? list[0];
  const s = selected ? await getRoundStandings(selected.id, now) : null;
  return { list, s, now: now.getTime() };
}

async function JudgingAdmin(props: PageProps<"/admin/judging">) {
  const { round } = await props.searchParams;
  const { list, s, now } = await load(typeof round === "string" ? round : undefined);
  if (!s) return <p className="text-sm text-muted-foreground">No rounds are set up yet. Add them in Event setup.</p>;

  const tracks = [...new Set(list.map((r) => r.trackName))];
  const scoresIn = s.rows.reduce((n, r) => n + r.judges, 0);
  const active = s.progress.filter((p) => p.scored > 0);
  const uneven = active.length > 1 && active.some((p) => p.scored < s.entries);
  const rows: PanelRow[] = s.rows.map((r) => ({
    teamId: r.teamId,
    teamCode: r.teamCode,
    teamName: r.teamName,
    problemCode: r.problemCode,
    judges: r.judges,
    average: r.average,
    normalised: r.normalised,
    stageLabel: STAGE_LABEL[r.stage],
    passed: stageRank(r.stage) >= stageRank(s.passStage),
    entered: r.entered,
    scores: r.scores.map((x) => ({ judge: x.judge, total: x.total })),
  }));
  const already = rows.filter((r) => r.passed).length;
  const defaultAdvance = s.round.shortlistedAt ? already : Math.min(rows.length, Math.max(1, Math.ceil(s.entries / 2)));
  const open = s.round.closesAt.getTime() > now;

  return (
    <div className="grid gap-6">
      <nav className="grid gap-3" aria-label="Rounds">
        {tracks.map((t) => (
          <div key={t} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="w-56 shrink-0 text-xs font-black uppercase tracking-[0.15em] text-muted-foreground">{t}</span>
            <div className="flex flex-wrap gap-1.5">
              {list
                .filter((r) => r.trackName === t)
                .map((r) => (
                  <Link
                    key={r.id}
                    href={`/admin/judging?round=${r.id}`}
                    aria-current={r.id === s.round.id ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition-colors",
                      r.id === s.round.id ? "bg-yrc-maroon text-white ring-yrc-maroon" : "bg-white text-yrc-ink ring-black/10 hover:bg-secondary",
                    )}
                  >
                    {r.shortlistedAt && <Check className="size-3.5" aria-label="Shortlist published" />}
                    {r.name.split(" — ")[0]}
                    {r.opensAt.getTime() > now ? <span className="font-normal opacity-70">· upcoming</span> : r.closesAt.getTime() > now && <span className="font-normal opacity-70">· open</span>}
                  </Link>
                ))}
            </div>
          </div>
        ))}
      </nav>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="card-premium p-5 sm:p-6">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-yrc-crimson">{s.trackName}</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-yrc-ink">{s.round.name}</h2>
          <p className="text-sm text-muted-foreground">
            {formatISTWindow(s.round.opensAt, s.round.closesAt)} · {s.round.isBlindJudging ? "blind judging" : "names shown to judges"}
          </p>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {[
              ["Entries", s.entries],
              ["Scores in", scoresIn],
              ["Judges active", active.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-secondary/50 px-4 py-3">
                <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                <dd className="text-2xl font-black tabular-nums text-yrc-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={cn("font-semibold", s.round.shortlistedAt ? "text-emerald-700" : "text-muted-foreground")}>
              {open ? `Submissions open until ${formatISTDateTime(s.round.closesAt)} IST` : s.round.shortlistedAt ? `Shortlist published ${formatISTDateTime(s.round.shortlistedAt)} IST` : "Shortlist not published yet"}
            </span>
            <a href={`/api/admin/export/scores?round=${s.round.id}`} className="inline-flex items-center gap-1 font-bold text-yrc-crimson hover:underline">
              <Download className="size-3.5" aria-hidden /> Scores (CSV)
            </a>
          </div>
        </div>
        <div className="card-premium p-5" aria-labelledby="judge-progress">
          <h2 id="judge-progress" className="text-sm font-extrabold text-yrc-ink">
            Judges
          </h2>
          {s.progress.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No judges yet. Give people the Judge role on the People page.</p>
          ) : (
            <ul className="mt-3 grid gap-3" data-testid="judge-progress">
              {s.progress.map((p) => (
                <li key={p.id}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-yrc-ink">{p.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {p.scored} / {s.entries}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
                    <div className={cn("h-full rounded-full", p.scored >= s.entries && s.entries > 0 ? "bg-emerald-500" : "bg-yrc-maroon")} style={{ width: `${s.entries ? Math.min(100, (p.scored / s.entries) * 100) : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ShortlistPanel
        roundId={s.round.id}
        rows={rows}
        passLabel={STAGE_LABEL[s.passStage]}
        blocker={s.blocker}
        defaultAdvance={defaultAdvance}
        unevenCoverage={uneven}
        publishedAt={s.round.shortlistedAt ? `${formatISTDateTime(s.round.shortlistedAt)} IST` : null}
      />
    </div>
  );
}

export default function AdminJudgingPage(props: PageProps<"/admin/judging">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <JudgingAdmin {...props} />
    </Suspense>
  );
}
