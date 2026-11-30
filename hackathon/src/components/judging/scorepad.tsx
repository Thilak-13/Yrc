"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Lock } from "lucide-react";
import { saveEvaluationAction } from "@/app/judge/actions";
import { Button } from "@/components/ui/button";
import type { RubricCriterion } from "@/db/schema";
import { formatISTDateTime } from "@/lib/event-format";
import { formatScore, weightedTotal } from "@/lib/judging/scoring";
import { cn } from "@/lib/utils";
import { useWarnBeforeLeaving } from "@/lib/form-hooks";

type Props = {
  roundId: string;
  teamCode: string;
  rubric: RubricCriterion[];
  initial: { scores: Record<string, number>; feedback: string; savedAt: Date } | null;
  /** Why this person can't score here (mentor, or the round is still open). */
  locked: string | null;
  nextHref: string | null;
  queueHref: string;
};

/** Order-independent signature (JSONB doesn't keep key order). */
const signature = (scores: Record<string, number>, feedback: string) =>
  JSON.stringify([Object.keys(scores).sort().map((k) => [k, scores[k]]), feedback.trim()]);

const ringTone = (total: number) => (total >= 7500 ? "text-emerald-600" : total >= 5000 ? "text-yrc-gold" : "text-yrc-crimson");

/** Rubric scoring with a live weighted total. The server recomputes the total from the same rule. */
export function Scorepad({ roundId, teamCode, rubric, initial, locked, nextHref, queueHref }: Props) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number>>(initial?.scores ?? {});
  const [feedback, setFeedback] = useState(initial?.feedback ?? "");
  const [saved, setSaved] = useState(initial ? signature(initial.scores, initial.feedback) : null);
  const [pending, startTransition] = useTransition();
  const done = rubric.filter((c) => scores[c.key] !== undefined).length;
  const complete = done === rubric.length && rubric.length > 0;
  const total = complete ? weightedTotal(rubric, scores) : null;
  const dirty = signature(scores, feedback) !== (saved ?? signature({}, ""));
  const totalWeight = rubric.reduce((s, c) => s + c.weight, 0) || 1;
  useWarnBeforeLeaving(dirty && !locked && !pending);
  const circumference = 2 * Math.PI * 34;

  function save(goNext: boolean) {
    startTransition(async () => {
      const res = await saveEvaluationAction(roundId, teamCode, scores, feedback);
      if (!res.ok) return void toast.error(res.error);
      setSaved(signature(scores, feedback));
      toast.success(`Saved ${teamCode} · ${formatScore(res.total)} / 100`);
      if (goNext) {
        if (nextHref) router.push(nextHref);
        else {
          toast.success("That's every entry in this round scored. Thank you!");
          router.push(queueHref);
        }
      } else router.refresh();
    });
  }

  return (
    <section className="card-premium hairline-top grid gap-5 p-5" aria-labelledby="scorepad-title" data-testid="scorepad">
      <div className="flex items-center gap-4">
        <div className="relative grid size-20 shrink-0 place-items-center">
          <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="40" cy="40" r="34" fill="none" strokeWidth="7" className="stroke-secondary" />
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              className={cn("transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none", total === null ? "stroke-muted" : "stroke-current", total !== null && ringTone(total))}
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - (total ?? 0) / 10000)}
            />
          </svg>
          <span className="text-xl font-black tabular-nums text-yrc-ink" data-testid="live-total">
            {total === null ? "—" : formatScore(total)}
          </span>
        </div>
        <div>
          <h2 id="scorepad-title" className="text-base font-extrabold text-yrc-ink">
            Your score
          </h2>
          <p className="text-xs text-muted-foreground">
            {complete ? "Out of 100, weighted by the rubric." : `${done} of ${rubric.length} criteria scored`}
          </p>
          {initial && !dirty && <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">Saved {formatISTDateTime(initial.savedAt)}</p>}
          {dirty && saved !== null && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Unsaved changes</p>}
        </div>
      </div>

      {locked && (
        <p className="flex items-start gap-2 rounded-xl bg-secondary px-3 py-2.5 text-xs text-muted-foreground" data-testid="scorepad-locked">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {locked}
        </p>
      )}

      <div className="grid gap-4">
        {rubric.map((c) => (
          <fieldset key={c.key} disabled={Boolean(locked)} className="grid gap-2 disabled:opacity-60">
            <legend className="flex w-full items-baseline justify-between gap-2 text-sm">
              <span className="font-bold text-yrc-ink">{c.label}</span>
              <span className="text-xs font-semibold text-muted-foreground">
                {Math.round((c.weight / totalWeight) * 100)}% · {scores[c.key] ?? "–"}/{c.maxScore}
              </span>
            </legend>
            {c.maxScore <= 10 ? (
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${c.maxScore + 1}, minmax(0, 1fr))` }} role="radiogroup" aria-label={c.label}>
                {Array.from({ length: c.maxScore + 1 }, (_, n) => {
                  const on = scores[c.key] === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`${c.label}: ${n} out of ${c.maxScore}`}
                      onClick={() => setScores((s) => ({ ...s, [c.key]: n }))}
                      className={cn(
                        "h-9 rounded-lg text-xs font-bold tabular-nums ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yrc-crimson",
                        on ? "bg-gradient-to-b from-yrc-crimson to-yrc-maroon text-white ring-yrc-maroon" : "bg-white text-yrc-ink ring-black/10 hover:bg-secondary",
                      )}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={c.maxScore}
                  step={1}
                  value={scores[c.key] ?? 0}
                  onChange={(e) => setScores((s) => ({ ...s, [c.key]: Number(e.target.value) }))}
                  className="w-full accent-yrc-maroon"
                  aria-label={c.label}
                />
                <span className="w-10 text-right text-sm font-bold tabular-nums">{scores[c.key] ?? "–"}</span>
              </div>
            )}
          </fieldset>
        ))}
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="judge-feedback" className="text-sm font-bold text-yrc-ink">
          Private notes
        </label>
        <textarea
          id="judge-feedback"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          disabled={Boolean(locked)}
          rows={3}
          maxLength={2000}
          placeholder="For the organisers only. Teams never see this."
          className="w-full rounded-xl border border-input bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        />
      </div>

      {!locked && (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="lg" className="h-11 rounded-xl" disabled={!complete || pending || !dirty} onClick={() => save(false)}>
            Save
          </Button>
          <Button type="button" size="lg" className="h-11 gap-1.5 rounded-xl font-bold" disabled={!complete || pending} onClick={() => save(true)} data-testid="save-next">
            {pending ? "Saving…" : nextHref ? "Save & next" : "Save & finish"} <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </section>
  );
}
