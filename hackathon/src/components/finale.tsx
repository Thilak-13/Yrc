"use client";

import { useEffect, useState, useTransition } from "react";
import { controlFinale } from "@/app/admin/finale/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { finaleSchema, type FinaleState } from "@/lib/finale/state";

export function Finale({ candidates }: { candidates?: string[] }) {
  const [state, setState] = useState<FinaleState | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [clock, setClock] = useState(0);
  const [offset, setOffset] = useState(0);
  const [pending, startTransition] = useTransition();
  const [queue, setQueue] = useState(candidates?.join("\n") ?? "");
  const [pitch, setPitch] = useState("300");
  const [questions, setQuestions] = useState("180");

  useEffect(() => {
    let stopped = false;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await fetch("/api/finale", { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (!response.ok) throw new Error();
        const data = await response.json();
        const next = finaleSchema.parse(data.state);
        if (!Number.isFinite(data.serverTime)) throw new Error();
        if (!stopped) { setClock(Date.now()); setState(next); setOffset(data.serverTime - Date.now()); setError(""); }
      } catch { if (!stopped) setError("Live connection lost. The displayed queue may be outdated; reconnecting…"); }
      if (!stopped) timer = setTimeout(refresh, 2000);
    }
    void refresh();
    const ticks = setInterval(() => setClock(Date.now()), 250);
    return () => { stopped = true; controller.abort(); clearTimeout(timer); clearInterval(ticks); };
  }, []);

  const remaining = state ? Math.max(0, Math.ceil((state.deadline === null ? state.remainingMs : state.deadline - (clock + offset)) / 1000)) : 0;
  const submit = (input: Parameters<typeof controlFinale>[0]) => startTransition(async () => {
    setMessage("");
    try { const result = await controlFinale(input); setMessage(result.ok ? "Saved. The live display will update shortly." : result.error ?? "Could not save."); }
    catch { setMessage("No confirmation received. Wait for the live update before retrying."); }
  });

  return <div className="grid gap-6">
    {error && <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-destructive">{error}</p>}
    <section className="card-premium grid gap-4 p-6 sm:p-10" aria-labelledby="pitch-title">
      <h2 id="pitch-title" className="text-2xl font-extrabold text-yrc-maroon">{state && state.current >= 0 ? state.queue[state.current] : "Waiting for the first pitch"}</h2>
      <p className="text-lg capitalize">{state?.phase ?? "Connecting…"}</p>
      <p className="text-6xl font-bold tabular-nums sm:text-8xl" aria-label={`${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds remaining`}>{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</p>
      {state && state.deadline !== null && remaining === 0 && <p className="font-semibold">Time is up. Await the organiser’s instruction.</p>}
      {state && <div><h3 className="font-bold">Coming up</h3><ol className="mt-2 grid gap-2">{state.queue.slice(state.current + 1).map((code) => <li key={code}>{code}</li>)}</ol>{state.queue.length > 0 && state.current === state.queue.length - 1 && <p>This is the final team.</p>}</div>}
    </section>
    {candidates && <section className="card-premium grid gap-5 p-6" aria-label="Finale controls">
      <h2 className="text-lg font-bold">Run the finale</h2>
      <p className="text-sm text-muted-foreground">The public display shows team codes only. Use Judging for scores and Results to publish awards.</p>
      <div className="flex flex-wrap gap-2">{(["next", "questions", "pause", "resume", "finish"] as const).map((command) => <Button key={command} variant="outline" disabled={pending || !state || !!error} onClick={() => state && submit({ command, revision: state.revision })}>{({ next: "Next team", questions: "Start Q&A", pause: "Pause", resume: "Resume", finish: "Finish session" })[command]}</Button>)}</div>
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (state) submit({ command: "configure", revision: state.revision, queue: queue.split(/\s+/).filter(Boolean), pitchSeconds: Number(pitch), questionSeconds: Number(questions) }); }}>
        <label className="grid gap-2 font-medium">Pitch order · one paid finalist code per line<textarea className="min-h-36 rounded-lg border p-3" value={queue} onChange={(e) => setQueue(e.target.value)} required /></label>
        <p className="text-sm text-muted-foreground">Eligible: {candidates.join(", ") || "No paid finalists yet. Publish the shortlist first."}</p>
        <label className="grid gap-2">Pitch duration (seconds)<Input type="number" min={30} max={1800} value={pitch} onChange={(e) => setPitch(e.target.value)} required /></label>
        <label className="grid gap-2">Q&A duration (seconds)<Input type="number" min={30} max={1800} value={questions} onChange={(e) => setQuestions(e.target.value)} required /></label>
        <Button disabled={pending || !state || !!error || !["ready", "finished"].includes(state.phase)}>Save queue and durations</Button>
      </form>
      <p role="status">{message}</p>
      <a className="font-semibold underline" href="/finale" target="_blank" rel="noreferrer">Open public pitch display</a>
    </section>}
  </div>;
}
