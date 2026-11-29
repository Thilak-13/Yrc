export const EVENT = {
  name: "YRC Hackathon 2027",
  host: "Youth Red Cross, Easwari Engineering College",
  // Built-in defaults (IST). The live values are edited on /admin/setup; these only fill the
  // first paint of the landing page before the saved dates stream in.
  registrationOpensAt: "2026-12-10T00:00:00+05:30",
  startsAt: "2027-01-29T09:00:00+05:30",
  endsAt: "2027-01-30T09:00:00+05:30",
  durationHours: 24,
  venue: "Easwari Engineering College, Ramapuram, Chennai",
} as const;

export const YRC_SITE_URL = process.env.NEXT_PUBLIC_YRC_SITE_URL ?? "https://www.yrceec.org.in";
