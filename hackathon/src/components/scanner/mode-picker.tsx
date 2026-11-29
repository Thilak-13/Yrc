"use client";

import { SCAN_MODES, SCAN_MODE_LABELS, type ScanMode } from "@/lib/scanner/contract";
import { cn } from "@/lib/utils";
import { MODE_STYLE } from "./modes";

export function ModePicker({ mode, onChange }: { mode: ScanMode; onChange: (m: ScanMode) => void }) {
  return (
    <div>
      <p id="scan-mode-label" className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        Scanning for
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-labelledby="scan-mode-label">
        {SCAN_MODES.map((m) => {
          const active = m === mode;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              data-mode={m}
              onClick={() => onChange(m)}
              className={cn(
                "flex min-h-14 items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold transition active:scale-[0.98]",
                active ? `${MODE_STYLE[m].chip} shadow-md` : "border-border bg-card text-foreground hover:border-yrc-maroon/40",
              )}
            >
              <span aria-hidden className="text-lg">
                {MODE_STYLE[m].icon}
              </span>
              <span className="leading-tight">{SCAN_MODE_LABELS[m]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
