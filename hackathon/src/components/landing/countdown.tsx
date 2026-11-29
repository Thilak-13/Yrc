"use client";

import { useEffect, useState } from "react";

type Phase = { label: string; target: number } | { label: string; target: null };

function phaseAt(now: number, opens: number, starts: number, ends: number): Phase {
  if (now < opens) return { label: "Registration opens in", target: opens };
  if (now < starts) return { label: "Hacking starts in", target: starts };
  if (now < ends) return { label: "Hackathon ends in", target: ends };
  return { label: "That's a wrap — thank you for building with us!", target: null };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Counts down to the next milestone. Renders a same-size placeholder until mounted (no hydration mismatch). */
export function Countdown({ opensAt, startsAt, endsAt }: { opensAt: string; startsAt: string; endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock only after mount, so SSR and hydration agree
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (now === null) return <div className="h-[118px]" aria-hidden />;
  const phase = phaseAt(now, Date.parse(opensAt), Date.parse(startsAt), Date.parse(endsAt));
  if (phase.target === null) return <p className="text-lg font-bold text-yrc-gold">{phase.label}</p>;

  const s = Math.max(0, Math.floor((phase.target - now) / 1000));
  const parts = [
    { v: Math.floor(s / 86400), l: "Days" },
    { v: Math.floor((s % 86400) / 3600), l: "Hours" },
    { v: Math.floor((s % 3600) / 60), l: "Minutes" },
    { v: s % 60, l: "Seconds" },
  ];
  return (
    <div className="grid justify-items-center gap-3" role="timer" aria-live="off">
      <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/60">{phase.label}</p>
      <div className="flex gap-2 sm:gap-3">
        {parts.map((p, i) => (
          <div key={p.l} className="flex items-center gap-2 sm:gap-3">
            <div className="glass w-[4.5rem] rounded-2xl px-2 py-3 text-center sm:w-24 sm:py-4">
              <div className="text-gold-gradient font-mono text-3xl font-black tabular-nums sm:text-4xl">{pad(p.v)}</div>
              <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.2em] text-white/55 sm:text-[10px]">{p.l}</div>
            </div>
            {i < parts.length - 1 && <span className="hidden text-2xl font-black text-white/25 sm:block">:</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
