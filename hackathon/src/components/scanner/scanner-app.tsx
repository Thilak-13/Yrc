"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { redeemScan, scanCounts } from "@/app/scanner/actions";
import { SCAN_MODES, SCAN_MODE_LABELS, type ScanCounts, type ScanMode, type ScanResult } from "@/lib/scanner/contract";
import { cn } from "@/lib/utils";
import { CameraView } from "./camera-view";
import { feedback, primeAudio } from "./feedback";
import { ManualEntry } from "./manual-entry";
import { ModePicker } from "./mode-picker";
import { MODE_STYLE, loadSavedMode, saveMode } from "./modes";
import { ResultCard, feedbackKindOf, resultSummary } from "./result-card";
import { InstallScanner } from "./install-scanner";
import { withScannerTimeout } from "@/lib/scanner/connection";

const DEBOUNCE_MS = 3000; // the same pass is ignored for 3 s, so one QR held in view scans once
const COUNTS_POLL_MS = 10_000;
const AUTO_DISMISS_MS = { success: 2500, warning: 5000, error: 5000 } as const;

export function ScannerApp() {
  const [mode, setMode] = useState<ScanMode>("GATE_CHECKIN");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [pending, setPending] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [counts, setCounts] = useState<ScanCounts[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [connection, setConnection] = useState<"checking" | "online" | "offline" | "unreachable" | "unauthorized">("checking");
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const refreshing = useRef(false);
  const lastScan = useRef<{ token: string; at: number } | null>(null);
  const busy = useRef(false);
  const modeRef = useRef(mode);

  // Restore the last-used mode after mount (localStorage isn't available during server render).
  useEffect(() => {
    const saved = loadSavedMode(SCAN_MODES);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after hydration
    if (saved) setMode(saved);
  }, []);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const refreshCounts = useCallback(async () => {
    if (refreshing.current || document.hidden) return;
    if (!navigator.onLine) { setConnection("offline"); return; }
    refreshing.current = true;
    try {
      const next = await withScannerTimeout(scanCounts());
      if (!navigator.onLine) { setConnection("offline"); return; }
      if (next === null) { setConnection("unauthorized"); setCounts([]); return; }
      setCounts(next);
      setConnection("online");
      setLastSynced(new Date().toLocaleTimeString());
    } catch {
      setConnection(navigator.onLine ? "unreachable" : "offline");
    } finally {
      refreshing.current = false;
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refreshCounts(), 0);
    const t = setInterval(() => void refreshCounts(), COUNTS_POLL_MS);
    const reconnect = () => void refreshCounts();
    const offline = () => setConnection("offline");
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [refreshCounts]);

  // Auto-dismiss the result card.
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), AUTO_DISMISS_MS[feedbackKindOf(result)]);
    return () => clearTimeout(t);
  }, [result]);

  const handleToken = useCallback(
    async (raw: string) => {
      const token = raw.trim();
      if (!token || busy.current || connection !== "online" || !navigator.onLine) return;
      const now = Date.now();
      if (lastScan.current && lastScan.current.token === token && now - lastScan.current.at < DEBOUNCE_MS) return;
      lastScan.current = { token, at: now };

      busy.current = true;
      setPending(true);
      setNetworkError(null);
      try {
        const r = await withScannerTimeout(redeemScan({ token, mode: modeRef.current }));
        if (r.status === "UNAUTHORIZED") setConnection("unauthorized");
        feedback(feedbackKindOf(r));
        setAnnouncement(resultSummary(r));
        setResult(r);
        void refreshCounts();
      } catch {
        feedback("error");
        setConnection(navigator.onLine ? "unreachable" : "offline");
        const msg = "Scan unconfirmed: the server may have recorded it. Reconnect, then scan this pass again to confirm its status. Do not admit or hand out an item until confirmed.";
        setNetworkError(msg);
        setAnnouncement(msg);
        lastScan.current = null; // allow an immediate retry of the same pass
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [refreshCounts, connection],
  );

  function changeMode(m: ScanMode) {
    primeAudio();
    modeRef.current = m;
    setMode(m);
    saveMode(m);
    lastScan.current = null; // a pass scanned for lunch may legitimately be scanned again for dinner
    setAnnouncement(`Now scanning for ${SCAN_MODE_LABELS[m]}`);
  }

  function dismiss() {
    setResult(null);
    lastScan.current = lastScan.current && { ...lastScan.current, at: Date.now() }; // don't instantly re-scan the pass still in view
  }

  const current = counts.find((c) => c.mode === mode);

  return (
    <div className="grid gap-5 pb-[max(2rem,env(safe-area-inset-bottom))]" onPointerDown={primeAudio}>
      <InstallScanner />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm" role="status" aria-live="polite">
        <div>
          <p className="font-semibold">{connection === "online" ? "Connected to server" : connection === "checking" ? "Connecting to server…" : connection === "unauthorized" ? "Scanner access expired. Sign in again." : "Scanning paused. Reconnect to the server."}</p>
          <p className="text-muted-foreground">{lastSynced ? `Counts last synced at ${lastSynced}.` : "Waiting for server counts."} Refreshes every 10 seconds.</p>
        </div>
        {connection === "unauthorized" ? <a className="font-semibold underline" href="/login?next=/scanner">Sign in</a> : <button type="button" className="min-h-11 font-semibold underline" onClick={() => void refreshCounts()}>Reconnect / refresh</button>}
      </div>
      <div
        className={cn("flex items-center justify-between gap-3 rounded-2xl px-4 py-4 shadow-md sm:px-6", MODE_STYLE[mode].banner)}
        data-testid="mode-banner"
        data-mode={mode}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">Now scanning</p>
          <p className="break-words text-2xl font-black leading-tight sm:text-3xl">
            <span aria-hidden>{MODE_STYLE[mode].icon} </span>
            {SCAN_MODE_LABELS[mode]}
          </p>
        </div>
        <div className="shrink-0 text-right" data-testid="mode-count">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">Done</p>
          <p className="font-mono text-2xl font-black tabular-nums">{current ? `${current.redeemed}/${current.total}` : "—"}</p>
        </div>
      </div>

      <CameraView onDetect={handleToken} paused={pending || result !== null || connection !== "online"} />

      {pending && <p className="text-center text-sm font-semibold text-muted-foreground">Checking pass…</p>}
      {networkError && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive" role="alert">
          {networkError}
        </p>
      )}

      <ManualEntry onSubmit={(t) => void handleToken(t)} disabled={pending || connection !== "online"} />

      <ModePicker mode={mode} onChange={changeMode} />

      <div className="sr-only" aria-live="assertive" aria-atomic="true" data-testid="scan-announcer">
        {announcement}
      </div>

      {result && <ResultCard result={result} onDismiss={dismiss} />}
    </div>
  );
}
