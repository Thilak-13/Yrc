import type { ScanMode } from "@/lib/scanner/contract";

/** One unmistakable colour per mode, so a volunteer can tell the active mode at a glance. */
export const MODE_STYLE: Record<ScanMode, { banner: string; chip: string; icon: string }> = {
  GATE_CHECKIN: { banner: "bg-yrc-maroon text-white", chip: "border-yrc-maroon bg-yrc-maroon text-white", icon: "🚪" },
  BREAKFAST: { banner: "bg-amber-500 text-amber-950", chip: "border-amber-500 bg-amber-500 text-amber-950", icon: "🍳" },
  LUNCH: { banner: "bg-emerald-600 text-white", chip: "border-emerald-600 bg-emerald-600 text-white", icon: "🍛" },
  DINNER: { banner: "bg-indigo-600 text-white", chip: "border-indigo-600 bg-indigo-600 text-white", icon: "🍽️" },
  MIDNIGHT_SNACK: { banner: "bg-violet-700 text-white", chip: "border-violet-700 bg-violet-700 text-white", icon: "🌙" },
  BOARDING: { banner: "bg-teal-600 text-white", chip: "border-teal-600 bg-teal-600 text-white", icon: "🛏️" },
  MERCH: { banner: "bg-yrc-gold text-yrc-ink", chip: "border-yrc-gold bg-yrc-gold text-yrc-ink", icon: "👕" },
};

export const MEAL_MODES: ReadonlySet<ScanMode> = new Set<ScanMode>(["BREAKFAST", "LUNCH", "DINNER", "MIDNIGHT_SNACK"]);

const STORAGE_KEY = "yrc-scanner-mode";

export function loadSavedMode(valid: readonly ScanMode[]): ScanMode | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v && (valid as readonly string[]).includes(v) ? (v as ScanMode) : null;
  } catch {
    return null;
  }
}

export function saveMode(mode: ScanMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* private mode / storage blocked: the mode just won't be remembered */
  }
}
