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
});
