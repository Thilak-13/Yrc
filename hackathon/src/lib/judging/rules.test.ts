import { describe, expect, it } from "vitest";
import {
  entryBlocker,
  judgingOpen,
  passStatusFor,
  planShortlist,
  roundOutcome,
  roundPhase,
  shortlistBlocker,
  type RoundRef,
} from "./rules";

const opensAt = new Date("2027-01-29T14:30:00Z");
const closesAt = new Date("2027-01-29T16:30:00Z");
const r1: RoundRef = { id: "r1", orderIndex: 1, name: "Round 1", shortlistedAt: null };
const r2: RoundRef = { id: "r2", orderIndex: 2, name: "Round 2", shortlistedAt: null };
const r3: RoundRef = { id: "r3", orderIndex: 3, name: "Round 3", shortlistedAt: null };
const shortlisted = (r: RoundRef): RoundRef => ({ ...r, shortlistedAt: new Date("2027-01-21T00:00:00Z") });

describe("windows", () => {
  it("opens and closes exactly on the server clock", () => {
    expect(roundPhase({ opensAt, closesAt }, new Date(opensAt.getTime() - 1))).toBe("UPCOMING");
    expect(roundPhase({ opensAt, closesAt }, opensAt)).toBe("OPEN");
    expect(roundPhase({ opensAt, closesAt }, new Date(closesAt.getTime() - 1))).toBe("OPEN");
    expect(roundPhase({ opensAt, closesAt }, closesAt)).toBe("CLOSED");
    expect([judgingOpen({ closesAt }, new Date(closesAt.getTime() - 1)), judgingOpen({ closesAt }, closesAt)]).toEqual([false, true]);
  });
});

describe("stages", () => {
  it("maps each round to the stage it leads to, the last round to the finale", () => {
    expect([passStatusFor(r1, 3), passStatusFor(r2, 3), passStatusFor(r3, 3)]).toEqual(["ROUND_1_PASSED", "ROUND_2_PASSED", "FINALIST"]);
    expect(passStatusFor(r1, 1)).toBe("FINALIST");
  });

  it("lets only paid, still-competing teams that passed earlier shortlists enter", () => {
    const rounds = [shortlisted(r1), r2, r3];
    expect(entryBlocker({ paid: false, stage: "REGISTERED" }, r1, rounds)).toMatch(/payment/);
    expect(entryBlocker({ paid: true, stage: "ELIMINATED" }, r2, rounds)).toMatch(/wasn't shortlisted/);
    expect(entryBlocker({ paid: true, stage: "CHECKED_IN" }, r2, rounds)).toBe("Only teams shortlisted in Round 1 can enter Round 2.");
    expect(entryBlocker({ paid: true, stage: "ROUND_1_PASSED" }, r2, rounds)).toBeNull();
    // No shortlist for Round 1 yet: everyone carries on.
    expect(entryBlocker({ paid: true, stage: "REGISTERED" }, r2, [r1, r2, r3])).toBeNull();
  });

  it("tells teams how a round went only once its shortlist is out", () => {
    const rounds = [shortlisted(r1), r2, r3];
    expect(roundOutcome("REGISTERED", r2, rounds)).toBe("PENDING");
    expect(roundOutcome("ROUND_1_PASSED", rounds[0], rounds)).toBe("ADVANCED");
    expect(roundOutcome("FINALIST", rounds[0], rounds)).toBe("ADVANCED");
    expect(roundOutcome("ELIMINATED", rounds[0], rounds)).toBe("NOT_ADVANCED");
  });
});

describe("shortlisting", () => {
  const ranked = [
    { teamId: "a", stage: "REGISTERED" as const, checkedIn: false },
    { teamId: "b", stage: "CHECKED_IN" as const, checkedIn: true },
    { teamId: "c", stage: "REGISTERED" as const, checkedIn: false },
  ];

  it("advances the top N and marks the rest out when asked", () => {
    expect(planShortlist({ round: r1, rounds: [r1, r2, r3], ranked, advance: 2, markOthers: true })).toEqual([
      { teamId: "a", from: "REGISTERED", to: "ROUND_1_PASSED" },
      { teamId: "b", from: "CHECKED_IN", to: "ROUND_1_PASSED" },
      { teamId: "c", from: "REGISTERED", to: "ELIMINATED" },
    ]);
  });

  it("re-publishing with a smaller cut-off moves teams back to where they stood", () => {
    const after = [
      { teamId: "a", stage: "ROUND_1_PASSED" as const, checkedIn: false },
      { teamId: "b", stage: "ROUND_1_PASSED" as const, checkedIn: true },
      { teamId: "c", stage: "ELIMINATED" as const, checkedIn: false },
    ];
    expect(planShortlist({ round: r1, rounds: [r1, r2, r3], ranked: after, advance: 1, markOthers: false })).toEqual([
      { teamId: "b", from: "ROUND_1_PASSED", to: "CHECKED_IN" },
      { teamId: "c", from: "ELIMINATED", to: "REGISTERED" },
    ]);
  });

  it("uses the earlier round's pass stage as the baseline for later rounds", () => {
    const later = [
      { teamId: "a", stage: "ROUND_1_PASSED" as const, checkedIn: true },
      { teamId: "b", stage: "ROUND_1_PASSED" as const, checkedIn: true },
    ];
    const rounds = [shortlisted(r1), r2, r3];
    expect(planShortlist({ round: r3, rounds, ranked: later, advance: 1, markOthers: false })).toEqual([
      { teamId: "a", from: "ROUND_1_PASSED", to: "FINALIST" },
    ]);
    expect(planShortlist({ round: r3, rounds, ranked: later, advance: 5, markOthers: true }).map((c) => c.to)).toEqual(["FINALIST", "FINALIST"]);
  });

  it("refuses while submissions are open, after a later shortlist, or once results are out", () => {
    const now = new Date(closesAt.getTime() + 60_000);
    expect(shortlistBlocker(r2, [r1, r2, r3], false, new Date(closesAt.getTime() - 1), closesAt)).toBe("Round 2 is still open for submissions.");
    expect(shortlistBlocker(r1, [r1, shortlisted(r2), r3], false, now, closesAt)).toBe("Round 2's shortlist is already out, so Round 1's can't change now.");
    expect(shortlistBlocker(r2, [r1, r2, r3], true, now, closesAt)).toMatch(/Unpublish/);
    expect(shortlistBlocker(r2, [r1, r2, r3], false, now, closesAt)).toBeNull();
  });
});
