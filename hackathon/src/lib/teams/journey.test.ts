import { describe, expect, it } from "vitest";
import { buildJourney, nextStep, type JourneyInput } from "./journey";

const base: JourneyInput = {
  registration: "OPEN",
  registrationOpensAt: new Date("2026-12-10T00:00:00+05:30"),
  registrationClosesAt: new Date("2027-01-20T23:59:00+05:30"),
  eventStartsAt: new Date("2027-01-29T09:00:00+05:30"),
  eventDates: "29–30 January 2027",
  roundOneClosesAt: new Date("2027-01-20T23:59:00+05:30"),
  team: null,
};
const team = { code: "YRC27-001", trackName: "Health", paid: false, isLeader: true, leadName: "Arun", problem: null, abstractLockedAt: null };
const states = (j: JourneyInput) => buildJourney(j).map((s) => `${s.key}:${s.state}`);

describe("participant journey", () => {
  it("starts with creating or joining a team while registration is open", () => {
    const steps = buildJourney(base);
    expect(nextStep(steps)?.cta).toEqual({ href: "/dashboard/team/new", label: "Create a team" });
    expect(states(base).slice(1).every((s) => s.endsWith(":upcoming"))).toBe(true);
  });

  it("offers no action before registration opens, and shows when it does", () => {
    const steps = buildJourney({ ...base, registration: "NOT_YET_OPEN" });
    expect(nextStep(steps)).toBeNull();
    expect(steps[0].due).toEqual(base.registrationOpensAt);
  });

  it("asks the lead to pay, and tells members they're waiting on the lead", () => {
    expect(nextStep(buildJourney({ ...base, team }))?.cta?.href).toBe("/dashboard/checkout");
    const member = buildJourney({ ...base, team: { ...team, isLeader: false } });
    expect(nextStep(member)).toMatchObject({ key: "pay", state: "waiting" });
    expect(nextStep(member)?.detail).toContain("Waiting for Arun");
  });

  it("moves to problem, then abstract, then all done", () => {
    const paid = { ...team, paid: true };
    expect(nextStep(buildJourney({ ...base, team: paid }))?.key).toBe("problem");
    const chosen = { ...paid, problem: { code: "HHT-01", title: "Donors" } };
    expect(nextStep(buildJourney({ ...base, team: chosen }))?.key).toBe("abstract");
    const done = { ...chosen, abstractLockedAt: new Date() };
    expect(nextStep(buildJourney({ ...base, team: done }))).toBeNull();
    expect(states({ ...base, team: done })).toEqual(["team:done", "pay:done", "problem:done", "abstract:done", "pass:done", "event:upcoming"]);
  });

  it("locks later steps until payment, and stops offering payment once registration closes", () => {
    expect(states({ ...base, team })).toEqual(["team:done", "pay:current", "problem:upcoming", "abstract:upcoming", "pass:upcoming", "event:upcoming"]);
    const closed = buildJourney({ ...base, registration: "CLOSED", team });
    expect(closed[1]).toMatchObject({ state: "upcoming", cta: undefined });
  });

  describe("event day", () => {
    const ready = { ...team, paid: true, problem: { code: "OI-01", title: "Campus" }, abstractLockedAt: new Date("2027-01-10T10:00:00Z") };
    const round = (orderIndex: number, phase: "UPCOMING" | "OPEN" | "CLOSED", extra: object = {}) => ({
      orderIndex,
      name: `Round ${orderIndex}`,
      opensAt: new Date("2027-01-29T14:30:00Z"),
      closesAt: new Date("2027-01-29T16:30:00Z"),
      phase,
      entered: false,
      outcome: "PENDING" as const,
      blocker: null,
      ...extra,
    });
    const at = new Date("2027-01-29T15:00:00Z");

    it("points at the open build round, with its closing time", () => {
      const rounds = [round(1, "CLOSED", { entered: true, outcome: "ADVANCED" }), round(2, "OPEN"), round(3, "UPCOMING")];
      const steps = buildJourney({ ...base, team: ready, rounds, now: at });
      expect(nextStep(steps)).toMatchObject({ key: "build", title: "Submit for Round 2", dueLabel: "Closes", dueWithTime: true, cta: { href: "/dashboard/submissions", label: "Submit your entry" } });
      expect(steps.find((s) => s.key === "abstract")?.detail).toBe("Shortlisted in Round 1. You're through!");
      expect(steps.find((s) => s.key === "event")?.state).toBe("done");
    });

    it("between rounds shows when the next one opens, then that entries are in", () => {
      const between = buildJourney({ ...base, team: ready, rounds: [round(1, "CLOSED"), round(2, "CLOSED", { entered: true }), round(3, "UPCOMING")], now: at });
      expect(nextStep(between)).toBeNull();
      expect(between.at(-1)).toMatchObject({ key: "build", state: "upcoming", dueLabel: "Opens", detail: "Round 3 is next." });
      const after = buildJourney({ ...base, team: ready, rounds: [round(1, "CLOSED"), round(2, "CLOSED", { entered: true }), round(3, "CLOSED")], now: at });
      expect(after.at(-1)).toMatchObject({ key: "build", state: "done", title: "Entries submitted" });
    });

    it("doesn't offer a round the team can't enter, and closes kindly for eliminated teams", () => {
      const blocked = buildJourney({ ...base, team: ready, rounds: [round(1, "CLOSED"), round(2, "OPEN", { blocker: "Only teams shortlisted in Round 1 can enter Round 2." })], now: at });
      expect(nextStep(blocked)).toBeNull();
      expect(blocked.at(-1)).toMatchObject({ title: "Shortlist results", detail: "Only teams shortlisted in Round 1 can enter Round 2." });
      const out = buildJourney({ ...base, team: ready, rounds: [round(1, "CLOSED", { outcome: "NOT_ADVANCED" }), round(2, "OPEN")], eliminated: true, now: at });
      expect(out.at(-1)).toMatchObject({ key: "build", state: "done", title: "Shortlist results" });
      expect(out.find((s) => s.key === "abstract")?.detail).toBe("Not shortlisted in Round 1 this time.");
    });
  });
});
