import { ClipboardCheck, EyeOff, Gauge, Mic } from "lucide-react";

const COMING = [
  { icon: EyeOff, title: "Blind review of idea abstracts", text: "Round 1: read each team's abstract with names and colleges hidden, and score it on the round's rubric." },
  { icon: ClipboardCheck, title: "Rubric scorepads", text: "Weighted criteria set by the organisers on Event setup, with private feedback notes." },
  { icon: Gauge, title: "Mid-point and final reviews", text: "Score prototypes on 29 January and final builds after the code freeze." },
  { icon: Mic, title: "Live finale jury panel", text: "Score finalists' pitches live; scores are normalised across judges." },
];

export default function JudgePage() {
  return (
    <div className="grid gap-6">
      <section className="card-premium hairline-top p-6">
        <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-crimson">Coming in Phase 5</p>
        <h2 className="mt-2 text-xl font-extrabold tracking-tight text-yrc-ink">Judging opens before Round 1 review</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          You have judge access. When judging opens, the teams assigned to you will appear here. Until then, here&apos;s what to expect.
        </p>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        {COMING.map((c) => (
          <div key={c.title} className="card-premium p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-yrc-gold/25 text-yrc-maroon">
              <c.icon className="size-5" aria-hidden />
            </span>
            <h3 className="mt-3 font-bold text-yrc-ink">{c.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{c.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
