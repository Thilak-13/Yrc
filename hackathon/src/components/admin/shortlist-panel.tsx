"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Info, Lock, Send } from "lucide-react";
import { publishShortlistAction } from "@/app/admin/judging/actions";
import { Button } from "@/components/ui/button";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { rankStandings, type RankBy } from "@/lib/judging/scoring";
import { firstName } from "@/lib/names";
import { cn } from "@/lib/utils";

export type PanelRow = {
  teamId: string;
  teamCode: string;
  teamName: string;
  problemCode: string | null;
  judges: number;
  average: number | null;
  normalised: number | null;
  stageLabel: string;
  passed: boolean;
  entered: boolean;
  scores: { judge: string; total: number }[];
};

type Props = {
  roundId: string;
  rows: PanelRow[];
  passLabel: string;
  blocker: string | null;
  defaultAdvance: number;
  unevenCoverage: boolean;
  publishedAt: string | null;
};

const fmtAvg = (v: number | null) => (v === null ? "—" : v.toFixed(1));
const fmtZ = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}`);

/** Live shortlist preview: change the cut-off or the ranking and see who goes through before publishing. */
export function ShortlistPanel({ roundId, rows, passLabel, blocker, defaultAdvance, unevenCoverage, publishedAt }: Props) {
  const router = useRouter();
  const [rankBy, setRankBy] = useState<RankBy>(unevenCoverage ? "normalised" : "average");
  const [advance, setAdvance] = useState(defaultAdvance);
  const [markOthers, setMarkOthers] = useState(true);
  const [notify, setNotify] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const ranked = useMemo(() => rankStandings(rows, rankBy, (id) => rows.find((r) => r.teamId === id)!.teamCode), [rows, rankBy]);
  const n = Math.max(0, Math.min(advance, ranked.length));
  const emailed = ranked.filter((r) => r.entered).length;

  function publish() {
    if (!confirming) return setConfirming(true);
    startTransition(async () => {
      const res = await publishShortlistAction(roundId, { advance: n, rankBy, markOthers, notify });
      setConfirming(false);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`Shortlist published: ${res.advanced} through, ${res.notAdvanced} not.${res.emailed ? ` Emailing ${res.emailed} teams.` : ""}`);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-5">
      <section className="card-premium hairline-top grid gap-5 p-5 sm:p-6" aria-labelledby="shortlist-controls">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 id="shortlist-controls" className="text-lg font-extrabold text-yrc-ink">
            Choose who goes through
          </h2>
          {publishedAt && <p className="text-xs font-semibold text-emerald-700">Last published {publishedAt}</p>}
        </div>
        <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-end">
          <div className="grid gap-1.5">
            <label htmlFor="advance" className="text-sm font-bold text-yrc-ink">
              Teams going through
            </label>
            <div className="flex items-center gap-2">
              <input
                id="advance"
                type="number"
                min={0}
                max={ranked.length}
                value={advance}
                onChange={(e) => {
                  setAdvance(Number(e.target.value) || 0);
                  setConfirming(false);
                }}
                className="h-11 w-24 rounded-xl border border-input bg-white px-3 text-center text-lg font-black tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <span className="text-sm text-muted-foreground">of {ranked.length}</span>
            </div>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-bold text-yrc-ink">Rank by</span>
            <div className="flex flex-wrap gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Rank by">
              {(
                [
                  ["normalised", "Normalised score", "Corrects for harsh or generous judges"],
                  ["average", "Average score", "Plain mean of the judges' totals"],
                ] as const
              ).map(([key, label, hint]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={rankBy === key}
                  onClick={() => {
                    setRankBy(key);
                    setConfirming(false);
                  }}
                  className={cn("flex-1 rounded-lg px-3 py-2 text-left", rankBy === key ? "bg-white shadow-xs ring-1 ring-black/5" : "hover:bg-white/60")}
                >
                  <span className={cn("block text-sm font-bold", rankBy === key ? "text-yrc-maroon" : "text-yrc-ink")}>{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        {unevenCoverage && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Judges scored different sets of teams, so the normalised ranking is the fairer one here.
          </p>
        )}
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={markOthers} onChange={(e) => setMarkOthers(e.target.checked)} className="size-4 accent-yrc-maroon" />
            Mark the rest as not advancing
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="size-4 accent-yrc-maroon" />
            Email every team that entered its result
          </label>
        </div>
        {blocker ? (
          <p className="flex items-start gap-2 rounded-xl bg-secondary px-3 py-2.5 text-sm text-muted-foreground" data-testid="shortlist-blocked">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> {blocker}
          </p>
        ) : (
          <div className="flex flex-col gap-3 border-t border-dashed pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" data-testid="shortlist-summary">
              <strong className="text-yrc-ink">{n}</strong> {n === 1 ? "team moves" : "teams move"} to <strong className="text-yrc-ink">{passLabel}</strong>
              {markOthers ? `, ${ranked.length - n} marked as not advancing` : ""}
              {notify ? `; ${emailed} teams emailed.` : "."}
            </p>
            <Button type="button" size="lg" className={cn("h-11 gap-2 rounded-xl px-5 font-bold", confirming && "ring-4 ring-yrc-gold/50")} disabled={pending} onClick={publish} data-testid="publish-shortlist">
              <Send className="size-4" aria-hidden /> {pending ? "Publishing…" : confirming ? "Confirm and publish" : publishedAt ? "Publish again" : "Publish shortlist"}
            </Button>
          </div>
        )}
      </section>

      <section className="card-premium overflow-hidden" aria-label="Standings">
        <ScrollRegion label="Standings table" hint="Swipe sideways to see every column.">
          <table className="w-full min-w-[46rem] text-sm" data-testid="standings">
            <thead className="bg-secondary/60 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Judges</th>
                <th className={cn("px-4 py-3 text-right", rankBy === "average" && "text-yrc-maroon")}>Average</th>
                <th className={cn("px-4 py-3 text-right", rankBy === "normalised" && "text-yrc-maroon")}>Normalised</th>
                <th className="px-4 py-3">Now</th>
                <th className="px-4 py-3">On publish</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => (
                <tr key={r.teamId} className={cn("border-t border-black/5", i < n ? "bg-emerald-50/40" : "", i === n && n > 0 && "border-t-2 border-t-yrc-gold")} data-testid="standing-row">
                  <td className="px-4 py-3 font-black tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-yrc-ink">{r.teamName}</span>
                    <span className="block font-mono text-xs text-yrc-crimson">
                      {r.teamCode}
                      {r.problemCode && <span className="font-sans text-muted-foreground"> · {r.problemCode}</span>}
                      {!r.entered && <span className="font-sans text-muted-foreground"> · no entry</span>}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground" title={r.scores.map((s) => `${s.judge}: ${(s.total / 100).toFixed(1)}`).join("\n")}>
                    {r.judges ? r.scores.map((s) => `${firstName(s.judge)} ${(s.total / 100).toFixed(0)}`).join(" · ") : "Not scored"}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{fmtAvg(r.average)}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{fmtZ(r.normalised)}</td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", r.passed ? "bg-emerald-100 text-emerald-900" : "bg-secondary text-muted-foreground")}>{r.stageLabel}</span>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold">
                    {i < n ? <span className="text-emerald-700">Goes through</span> : markOthers ? <span className="text-muted-foreground">Not advancing</span> : <span className="text-muted-foreground">Stays</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
        {n > 0 && n < ranked.length && <p className="border-t border-black/5 px-4 py-2.5 text-xs text-muted-foreground">The gold line marks the cut-off.</p>}
      </section>
    </div>
  );
}
