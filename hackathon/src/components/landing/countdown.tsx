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

/** Counts down to the next milestone. Renders nothing until mounted to avoid a hydration mismatch. */
export function Countdown({ opensAt, startsAt, endsAt }: { opensAt: string; startsAt: string; endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock only after mount, so SSR and hydration agree
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (now === null) return <div className="h-[104px]" aria-hidden />;
  const phase = phaseAt(now, Date.parse(opensAt), Date.parse(startsAt), Date.parse(endsAt));
  if (phase.target === null) return <p className="text-lg font-bold text-yrc-gold">{phase.label}</p>;

  const s = Math.max(0, Math.floor((phase.target - now) / 1000));
  const parts = [
    { v: Math.floor(s / 86400), l: "Days" },
    { v: Math.floor((s % 86400) / 3600), l: "Hours" },
    { v: Math.floor((s % 3600) / 60), l: "Min" },
    { v: s % 60, l: "Sec" },
  ];
  return (
    <div className="grid justify-items-center gap-3" role="timer" aria-live="off">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/70">{phase.label}</p>
      <div className="flex gap-2 sm:gap-3">
        {parts.map((p) => (
          <div key={p.l} className="w-16 rounded-2xl border border-white/15 bg-white/5 px-2 py-3 text-center backdrop-blur sm:w-20">
            <div className="font-mono text-2xl font-black tabular-nums text-white sm:text-3xl">{pad(p.v)}</div>
            <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-yrc-gold">{p.l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
