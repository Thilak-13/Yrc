"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

const subscribe = (tick: () => void) => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
};

/** "2d 4h", "1h 20m", "12m 05s", "45s" */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

/**
 * A live "Closes in 1h 20m" label. The server's clock seeds the first render (no hydration
 * mismatch); when the moment passes, the page is refreshed so the server re-decides what's open.
 */
export function RoundClock({ target, serverNow, prefix, done }: { target: number; serverNow: number; prefix: string; done: string }) {
  const router = useRouter();
  const now = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => serverNow,
  );
  const left = target - now;
  const refreshed = useRef(false);
  useEffect(() => {
    if (left <= 0 && !refreshed.current && target > serverNow) {
      refreshed.current = true;
      router.refresh();
    }
  }, [left, router, serverNow, target]);
  return (
    <span className="tabular-nums" role="timer" aria-live="off">
      {left > 0 ? `${prefix} ${formatDuration(left)}` : done}
    </span>
  );
}
