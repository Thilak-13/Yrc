"use client";

import { SCAN_MODE_LABELS, type ScanResult } from "@/lib/scanner/contract";
import { cn } from "@/lib/utils";
import type { FeedbackKind } from "./feedback";
import { MEAL_MODES } from "./modes";

const DIET = {
  VEG: { label: "VEG", className: "bg-emerald-600 text-white ring-emerald-300" },
  NON_VEG: { label: "NON-VEG", className: "bg-red-700 text-white ring-red-300" },
  JAIN: { label: "JAIN", className: "bg-amber-400 text-amber-950 ring-amber-200" },
} as const;

export function feedbackKindOf(r: ScanResult): FeedbackKind {
  if (r.ok) return "success";
  return r.status === "ALREADY_REDEEMED" ? "warning" : "error";
}

const IST_TIME = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" });
};

function headline(r: ScanResult): { title: string; detail?: string } {
  const what = SCAN_MODE_LABELS[r.mode];
  switch (r.status) {
    case "REDEEMED":
      return { title: r.mode === "GATE_CHECKIN" ? "Checked in" : `${what} — OK` };
    case "ALREADY_REDEEMED":
      return {
        title: r.mode === "GATE_CHECKIN" ? "Already checked in" : `${what} already claimed`,
        detail: `At ${IST_TIME(r.redeemedAt)}${r.redeemedByName ? ` by ${r.redeemedByName}` : ""}`,
      };
    case "NOT_ENTITLED":
      return { title: "Not included", detail: r.message };
    case "UNPAID":
      return { title: "Team hasn't paid", detail: "Send them to the registration desk." };
    case "INVALID_PASS":
      return { title: "Invalid pass", detail: "This QR code isn't a YRC Hackathon pass, or it's damaged. Ask for the pass on their dashboard." };
    case "UNAUTHORIZED":
      return { title: "Not authorised", detail: "Your session expired or this account can't scan. Sign in again." };
  }
}

/** A short plain-text summary for screen readers (aria-live). */
export function resultSummary(r: ScanResult): string {
  const h = headline(r);
  const who = "person" in r ? `${r.person.fullName}, team ${r.person.teamCode}. ` : "";
  return `${h.title}. ${who}${h.detail ?? ""}`.trim();
}

export function ResultCard({ result, onDismiss }: { result: ScanResult; onDismiss: () => void }) {
  const kind = feedbackKindOf(result);
  const h = headline(result);
  const person = "person" in result ? result.person : null;
  const isMeal = MEAL_MODES.has(result.mode);

  return (
    <button
      type="button"
      onClick={onDismiss}
      data-testid="scan-result"
      data-status={result.status}
      aria-label={`${h.title}. Tap to scan the next pass.`}
      className={cn(
        "fixed inset-0 z-50 flex w-full flex-col items-stretch justify-center gap-5 overflow-y-auto px-5 py-8 text-left",
        kind === "success" && "bg-emerald-600 text-white",
        kind === "warning" && "bg-amber-400 text-amber-950",
        kind === "error" && "bg-red-700 text-white",
      )}
    >
      <span className="text-center text-6xl" aria-hidden>
        {kind === "success" ? "✓" : kind === "warning" ? "!" : "✕"}
      </span>
      <span className="block text-center text-3xl font-black leading-tight sm:text-4xl">{h.title}</span>
      {h.detail && <span className="block text-center text-lg font-semibold opacity-90">{h.detail}</span>}

      {person && (
        <span className="mx-auto block w-full max-w-md rounded-2xl bg-black/15 p-5">
          <span className="block text-2xl font-extrabold leading-tight" data-testid="scan-person">
            {person.fullName}
          </span>
          <span className="mt-1 block font-mono text-lg font-bold tracking-wider">{person.teamCode}</span>
          <span className="block text-base opacity-90">{person.teamName}</span>
          {person.institution && <span className="block text-sm opacity-80">{person.institution}</span>}

          {isMeal && person.dietaryPref && (
            <span
              data-testid="scan-diet"
              className={cn("mt-4 block rounded-xl py-3 text-center text-4xl font-black tracking-wider ring-4", DIET[person.dietaryPref].className)}
            >
              {DIET[person.dietaryPref].label}
            </span>
          )}
          {result.mode === "MERCH" && (
            <span data-testid="scan-tshirt" className="mt-4 block rounded-xl bg-white py-3 text-center text-4xl font-black text-yrc-ink">
              Size {person.tshirtSize ?? "—"}
            </span>
          )}
        </span>
      )}

      <span className="block text-center text-sm font-semibold opacity-80">Tap anywhere to scan the next pass</span>
    </button>
  );
}
