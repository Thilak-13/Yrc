import type { RubricCriterion } from "./schema";

/**
 * PLACEHOLDER event data for YRC Hackathon 2027.
 * Dates come from the organisers; every price, track, add-on, problem statement and rubric
 * below is a stand-in until they supply the real values (all editable later from /admin).
 * Amounts are in paise (₹1 = 100 paise). Times are IST.
 */

export const EVENT_SETTINGS = {
  name: "YRC Hackathon 2027",
  tagline: "24 hours of building for health, humanity and community.",
  venue: "Easwari Engineering College, Ramapuram, Chennai",
  registrationOpensAt: new Date("2026-12-10T00:00:00+05:30"),
  registrationClosesAt: new Date("2027-01-20T23:59:59+05:30"),
  startsAt: new Date("2027-01-29T09:00:00+05:30"),
  endsAt: new Date("2027-01-30T09:00:00+05:30"),
};

export const TRACKS = [
  {
    slug: "health-humanitarian",
    name: "Health & Humanitarian Tech",
    description: "[Placeholder] Build for blood donation, first aid, disaster relief and community health.",
    pricingMode: "PER_TEAM" as const,
    basePricePaise: 100_000, // ₹1,000 per team
    gstPercent: 18,
    minTeamSize: 2,
    maxTeamSize: 4,
    allowSplitPayment: false,
  },
  {
    slug: "open-innovation",
    name: "Open Innovation",
    description: "[Placeholder] Any idea that makes campus or community life better.",
    pricingMode: "PER_MEMBER" as const,
    basePricePaise: 30_000, // ₹300 per member
    gstPercent: 18,
    minTeamSize: 1,
    maxTeamSize: 4,
    allowSplitPayment: true,
  },
];

// trackSlug null = offered on every track
export const ADDONS = [
  { slug: "lunch-day1", name: "Lunch (29 Jan)", category: "FOOD", scope: "PER_MEMBER", pricePaise: 12_000, entitlementType: "LUNCH", stockRemaining: null },
  { slug: "dinner-day1", name: "Dinner (29 Jan)", category: "FOOD", scope: "PER_MEMBER", pricePaise: 12_000, entitlementType: "DINNER", stockRemaining: null },
  { slug: "midnight-snack", name: "Midnight snacks", category: "FOOD", scope: "PER_MEMBER", pricePaise: 6_000, entitlementType: "MIDNIGHT_SNACK", stockRemaining: null },
  { slug: "breakfast-day2", name: "Breakfast (30 Jan)", category: "FOOD", scope: "PER_MEMBER", pricePaise: 8_000, entitlementType: "BREAKFAST", stockRemaining: null },
  { slug: "rest-area", name: "Overnight rest area", category: "BOARDING", scope: "PER_MEMBER", pricePaise: 20_000, entitlementType: "BOARDING", stockRemaining: 100 },
  { slug: "event-tshirt", name: "Event T-shirt", category: "MERCH", scope: "PER_MEMBER", pricePaise: 39_900, entitlementType: "MERCH", stockRemaining: 200 },
  { slug: "hardware-kit", name: "Hardware starter kit (per team)", category: "HARDWARE", scope: "PER_TEAM", pricePaise: 50_000, entitlementType: null, stockRemaining: 20, maxQuantity: 2 },
] as const;

export const PROBLEM_STATEMENTS = [
  { trackSlug: "health-humanitarian", code: "HHT-01", title: "Smart blood-donor matching & camp logistics", domain: "Healthcare", difficulty: "Medium", maxTeams: 10 },
  { trackSlug: "health-humanitarian", code: "HHT-02", title: "First-aid triage assistant for campus emergencies", domain: "Healthcare", difficulty: "Hard", maxTeams: 10 },
  { trackSlug: "health-humanitarian", code: "HHT-03", title: "Disaster-relief volunteer coordination", domain: "Humanitarian", difficulty: "Medium", maxTeams: 10 },
  { trackSlug: "open-innovation", code: "OI-01", title: "Low-waste, sustainable campus", domain: "Sustainability", difficulty: "Easy", maxTeams: 15 },
  { trackSlug: "open-innovation", code: "OI-02", title: "Accessible learning tools", domain: "Education", difficulty: "Medium", maxTeams: 15 },
  { trackSlug: "open-innovation", code: "OI-03", title: "Open problem — bring your own idea", domain: "Open", difficulty: "Any", maxTeams: null },
] as const;

const IDEA_RUBRIC: RubricCriterion[] = [
  { key: "problem", label: "Problem understanding", maxScore: 10, weight: 30 },
  { key: "innovation", label: "Innovation", maxScore: 10, weight: 40 },
  { key: "feasibility", label: "Feasibility", maxScore: 10, weight: 30 },
];
const BUILD_RUBRIC: RubricCriterion[] = [
  { key: "progress", label: "Progress against plan", maxScore: 10, weight: 50 },
  { key: "technical", label: "Technical depth", maxScore: 10, weight: 50 },
];
const FINAL_RUBRIC: RubricCriterion[] = [
  { key: "impact", label: "Impact", maxScore: 10, weight: 30 },
  { key: "execution", label: "Execution & completeness", maxScore: 10, weight: 30 },
  { key: "innovation", label: "Innovation", maxScore: 10, weight: 20 },
  { key: "presentation", label: "Presentation", maxScore: 10, weight: 20 },
];

export const ROUNDS = [
  { orderIndex: 1, name: "Round 1 — Idea Abstract", opensAt: new Date("2026-12-10T00:00:00+05:30"), closesAt: new Date("2027-01-20T23:59:59+05:30"), isBlindJudging: true, rubricJson: IDEA_RUBRIC },
  { orderIndex: 2, name: "Round 2 — Mid-Point Prototype", opensAt: new Date("2027-01-29T20:00:00+05:30"), closesAt: new Date("2027-01-29T22:00:00+05:30"), isBlindJudging: true, rubricJson: BUILD_RUBRIC },
  { orderIndex: 3, name: "Round 3 — Final Code Freeze", opensAt: new Date("2027-01-30T05:00:00+05:30"), closesAt: new Date("2027-01-30T07:00:00+05:30"), isBlindJudging: false, rubricJson: FINAL_RUBRIC },
];
