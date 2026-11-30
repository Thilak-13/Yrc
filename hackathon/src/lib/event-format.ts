/** Dates on this site are always shown and entered in Indian Standard Time (UTC+05:30). */
const IST_OFFSET_MINUTES = 330;
const TZ = "Asia/Kolkata";

/** "10 December 2026" */
export function formatISTDate(d: Date): string {
  return d.toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
}

/** "29 Jan, 9:00 am" */
export function formatISTDateTime(d: Date): string {
  return d.toLocaleString("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** "10:00 pm" */
export function formatISTTime(d: Date): string {
  return d.toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
}

/** "29 Jan, 8:00 pm – 10:00 pm IST", or with both dates when the window spans days. */
export function formatISTWindow(opens: Date, closes: Date): string {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
  const end = day(opens) === day(closes) ? formatISTTime(closes) : formatISTDateTime(closes);
  return `${formatISTDateTime(opens)} – ${end} IST`;
}

/** "29–30 January 2027", or "31 January – 1 February 2027" across months. */
export function formatEventDates(starts: Date, ends: Date): string {
  const part = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: TZ, ...o });
  const [sDay, sMonth, sYear] = [part(starts, { day: "numeric" }), part(starts, { month: "long" }), part(starts, { year: "numeric" })];
  const [eDay, eMonth, eYear] = [part(ends, { day: "numeric" }), part(ends, { month: "long" }), part(ends, { year: "numeric" })];
  if (sYear !== eYear) return `${sDay} ${sMonth} ${sYear} – ${eDay} ${eMonth} ${eYear}`;
  if (sMonth !== eMonth) return `${sDay} ${sMonth} – ${eDay} ${eMonth} ${eYear}`;
  if (sDay === eDay) return `${sDay} ${sMonth} ${sYear}`;
  return `${sDay}–${eDay} ${sMonth} ${sYear}`;
}

/** Value for <input type="datetime-local">, in IST: "2027-01-29T09:00". */
export function toISTInput(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

export const IST_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Parses a datetime-local value as IST. Returns null if it isn't one. */
export function fromISTInput(value: string): Date | null {
  if (!IST_INPUT_PATTERN.test(value)) return null;
  const d = new Date(`${value}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}
