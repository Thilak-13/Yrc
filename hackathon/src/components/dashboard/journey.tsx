import Link from "next/link";
import { ArrowRight, Check, CreditCard, FileText, Hammer, Heart, Hourglass, Lightbulb, PartyPopper, QrCode, Rocket, Trophy, Users } from "lucide-react";
import { formatISTDate, formatISTDateTime } from "@/lib/event-format";
import type { JourneyStep, StepKey } from "@/lib/teams/journey";
import { cn } from "@/lib/utils";

const ICON: Record<StepKey, typeof Users> = { team: Users, pay: CreditCard, problem: Lightbulb, abstract: FileText, pass: QrCode, event: Rocket, build: Hammer };

const dueText = (s: JourneyStep) => (s.due ? (s.dueWithTime ? `${formatISTDateTime(s.due)} IST` : formatISTDate(s.due)) : "");

function daysLeft(due: Date, now: number) {
  const ms = due.getTime() - now;
  if (ms >= 0 && ms < 86_400_000) {
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return h > 0 ? `${h}h ${m}m left` : `${m} min left`;
  }
  const d = Math.ceil((due.getTime() - now) / 86_400_000);
  if (d < 0) return null;
  return d === 0 ? "due today" : d === 1 ? "1 day left" : `${d} days left`;
}

/** The highlighted "do this next" card at the top of the dashboard. */
export function NextUpCard({ step, now, allDoneText }: { step: JourneyStep | null; now: number; allDoneText: string }) {
  if (!step) {
    return (
      <section className="bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-950 p-6 text-white shadow-premium-lg sm:p-8" data-testid="next-up">
        <p className="text-xs font-black uppercase tracking-[0.3em] text-emerald-200">All set</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">You&apos;re ready for the hackathon</h2>
        <p className="mt-2 max-w-xl text-white/80">{allDoneText}</p>
      </section>
    );
  }
  const left = step.due ? daysLeft(step.due, now) : null;
  const waiting = step.state === "waiting";
  return (
    <section className="bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink p-6 text-white shadow-premium-lg sm:p-8" data-testid="next-up">
      <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-yrc-gold/20 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">
            {waiting && <Hourglass className="size-3.5" aria-hidden />} {waiting ? "Waiting on your team" : "Next up"}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl" data-testid="next-up-title">
            {step.title}
          </h2>
          <p className="mt-2 max-w-xl text-white/80">{step.detail}</p>
          {step.due && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90">
              {step.dueLabel === "Closes" ? "Closes" : step.dueLabel === "Opens" ? "Opens" : "Due"} {dueText(step)}
              {left && <span className="text-yrc-gold">· {left}</span>}
            </p>
          )}
        </div>
        {step.cta && (
          <Link href={step.cta.href} className="btn-gold-premium btn-shine inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl px-6 text-base font-black" data-testid="next-up-cta">
            {step.cta.label} <ArrowRight className="size-5" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

export type JourneyEnd =
  | { kind: "winner"; teamName: string; awards: string[]; hasCertificates: boolean }
  | { kind: "out"; teamName: string; resultsOut: boolean }
  | { kind: "wrap"; hasCertificates: boolean };

/** Replaces "Next up" once there's nothing left to do: a win, a kind goodbye, or the wrap-up. */
export function JourneyEndCard({ end }: { end: JourneyEnd }) {
  const cta =
    end.kind === "out" && !end.resultsOut ? { href: "/dashboard/submissions", label: "See your entries" } : { href: "/winners", label: "See the winners" };
  const { eyebrow, title, text, Icon, tone } =
    end.kind === "winner"
      ? {
          eyebrow: "Congratulations",
          title: end.awards.length === 1 ? `${end.awards[0]}: ${end.teamName}` : `${end.teamName} won ${end.awards.length} awards`,
          text: `${end.awards.length > 1 ? `${end.awards.join(" and ")}. ` : ""}Well earned. ${end.hasCertificates ? "Your certificates are below, ready to download and share." : "Your certificates will appear here soon."}`,
          Icon: Trophy,
          tone: "from-yrc-crimson via-yrc-maroon to-yrc-ink",
        }
      : end.kind === "out"
        ? {
            eyebrow: "Thank you",
            title: "Thank you for building with us",
            text: `${end.teamName} wasn't shortlisted to continue this time. Your entries stay on the Submissions page${end.resultsOut ? ", and the winners have been announced." : "."}`,
            Icon: Heart,
            tone: "from-[#4a3438] via-[#3a2629] to-yrc-ink",
          }
        : {
            eyebrow: "That's a wrap",
            title: "Thank you for an incredible 24 hours",
            text: `The results are out. ${end.hasCertificates ? "Your certificates are below." : "Your certificates will appear here soon."}`,
            Icon: PartyPopper,
            tone: "from-yrc-crimson via-yrc-maroon to-yrc-ink",
          };
  return (
    <section className={cn("bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br p-6 text-white shadow-premium-lg sm:p-8", tone)} data-testid="next-up" data-end={end.kind}>
      <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-yrc-gold/20 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-yrc-gold ring-1 ring-white/15">
            <Icon className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">{eyebrow}</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
            <p className="mt-2 max-w-xl text-white/80">{text}</p>
          </div>
        </div>
        <Link href={cta.href} className="btn-gold-premium btn-shine inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl px-6 text-base font-black">
          {cta.label} <ArrowRight className="size-5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** The full journey as a vertical tracker: done, current, waiting and upcoming steps with deadlines. */
export function JourneyTracker({ steps }: { steps: JourneyStep[] }) {
  return (
    <section className="card-premium p-5 sm:p-6" aria-labelledby="journey-title">
      <h2 id="journey-title" className="text-base font-extrabold tracking-tight text-yrc-ink">
        Your journey
      </h2>
      <p className="text-xs text-muted-foreground">
        {/* Hackathon day is a date, not a task, so it doesn't count towards progress. */}
        {steps.filter((s) => s.key !== "event" && s.state === "done").length} of {steps.filter((s) => s.key !== "event").length} steps complete
      </p>
      <ol className="mt-5 grid gap-1" data-testid="journey">
        {steps.map((s, i) => {
          const Icon = ICON[s.key];
          const last = i === steps.length - 1;
          return (
            <li key={s.key} className="relative flex gap-3 pb-4" data-state={s.state} data-step={s.key}>
              {!last && <span className={cn("absolute left-[17px] top-10 bottom-0 w-0.5 rounded", s.state === "done" ? "bg-emerald-500/60" : "bg-border")} aria-hidden />}
              <span
                className={cn(
                  "relative grid size-9 shrink-0 place-items-center rounded-full ring-4 ring-white",
                  s.state === "done" && "bg-emerald-600 text-white",
                  s.state === "current" && "bg-yrc-maroon text-white shadow-[0_0_0_4px_rgb(235_216_110/0.6)]",
                  s.state === "waiting" && "bg-yrc-gold text-yrc-ink",
                  s.state === "upcoming" && "bg-muted text-muted-foreground",
                )}
              >
                {s.state === "done" ? <Check className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
              </span>
              <div className="min-w-0 pt-1">
                <p className={cn("text-sm font-bold", s.state === "upcoming" ? "text-muted-foreground" : "text-yrc-ink")}>
                  {s.title}
                  <span className="sr-only"> ({s.state})</span>
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
                {s.due && s.state !== "done" && (
                  <p className="mt-0.5 text-[11px] font-semibold text-yrc-crimson">
                    {s.dueLabel ?? "By"} {dueText(s)}
                  </p>
                )}
                {s.cta && s.state !== "current" && (
                  <Link href={s.cta.href} className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-yrc-crimson hover:underline">
                    {s.cta.label} <ArrowRight className="size-3" aria-hidden />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
