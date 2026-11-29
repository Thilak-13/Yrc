import { describe, expect, it } from "vitest";
import { computeQuote, formatINR, gstOn, PricingError, type PricingAddon, type PricingTrack } from "./pricing";

const perTeam: PricingTrack = { id: "t1", name: "Health", pricingMode: "PER_TEAM", basePricePaise: 100_000, gstPercent: 18, minTeamSize: 2, maxTeamSize: 4 };
const perMember: PricingTrack = { ...perTeam, id: "t2", name: "Open", pricingMode: "PER_MEMBER", basePricePaise: 30_000, minTeamSize: 1 };
const members = [
  { id: "m1", fullName: "Asha" },
  { id: "m2", fullName: "Ravi" },
  { id: "m3", fullName: "Meena" },
];
const addon = (o: Partial<PricingAddon>): PricingAddon => ({
  id: "a", name: "Lunch", scope: "PER_MEMBER", pricePaise: 12_000, maxQuantity: 1, stockRemaining: null, isActive: true, trackId: null, ...o,
});
const lunch = addon({ id: "lunch" });
const kit = addon({ id: "kit", name: "Hardware kit", scope: "PER_TEAM", pricePaise: 50_000, maxQuantity: 2, stockRemaining: 3 });
const tshirt = addon({ id: "tee", name: "T-shirt", pricePaise: 39_900, stockRemaining: 2 });

describe("base registration", () => {
  it("charges a flat fee per team regardless of size", () => {
    const q = computeQuote({ track: perTeam, members, addons: [], selections: [] });
    expect(q.subtotalPaise).toBe(100_000);
    expect(q.gstPaise).toBe(18_000);
    expect(q.totalPaise).toBe(118_000);
  });

  it("multiplies the fee by headcount per member", () => {
    const q = computeQuote({ track: perMember, members, addons: [], selections: [] });
    expect(q.lines[0]).toMatchObject({ quantity: 3, unitPricePaise: 30_000, lineTotalPaise: 90_000 });
    expect(q.totalPaise).toBe(90_000 + 16_200);
  });

  it("enforces the track's team size", () => {
    expect(() => computeQuote({ track: perTeam, members: members.slice(0, 1), addons: [], selections: [] })).toThrow(PricingError);
    const five = [...members, { id: "m4", fullName: "D" }, { id: "m5", fullName: "E" }];
    expect(() => computeQuote({ track: perTeam, members: five, addons: [], selections: [] })).toThrow(/2–4 members/);
  });
});

describe("add-ons", () => {
  it("prices per-member and per-team add-ons into one subtotal", () => {
    const q = computeQuote({
      track: perTeam,
      members,
      addons: [lunch, kit],
      selections: [
        { addonId: "lunch", teamMemberId: "m1", qty: 1 },
        { addonId: "lunch", teamMemberId: "m2", qty: 1 },
        { addonId: "kit", qty: 2 },
      ],
    });
    expect(q.subtotalPaise).toBe(100_000 + 2 * 12_000 + 2 * 50_000);
    expect(q.lines.map((l) => l.description)).toContain("Lunch — Ravi");
    expect(q.stockDemand).toEqual({ kit: 2 });
    for (const l of q.lines) expect(l.lineTotalPaise).toBe(l.quantity * l.unitPricePaise);
  });

  it("rejects unknown, inactive or other-track add-ons", () => {
    const base = { track: perTeam, members };
    expect(() => computeQuote({ ...base, addons: [], selections: [{ addonId: "nope", teamMemberId: "m1", qty: 1 }] })).toThrow(/not available/);
    expect(() =>
      computeQuote({ ...base, addons: [addon({ id: "x", isActive: false })], selections: [{ addonId: "x", teamMemberId: "m1", qty: 1 }] }),
    ).toThrow(/not available/);
    expect(() =>
      computeQuote({ ...base, addons: [addon({ id: "y", trackId: "t2" })], selections: [{ addonId: "y", teamMemberId: "m1", qty: 1 }] }),
    ).toThrow(/not offered/);
  });

  it("requires a valid member for per-member add-ons and forbids one on team add-ons", () => {
    const base = { track: perTeam, members, addons: [lunch, kit] };
    expect(() => computeQuote({ ...base, selections: [{ addonId: "lunch", qty: 1 }] })).toThrow(/specific team member/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "lunch", teamMemberId: "stranger", qty: 1 }] })).toThrow(/specific team member/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "kit", teamMemberId: "m1", qty: 1 }] })).toThrow(/team add-on/);
  });

  it("rejects duplicates, bad quantities and over-limit quantities", () => {
    const base = { track: perTeam, members, addons: [lunch, kit] };
    const dup = { addonId: "lunch", teamMemberId: "m1", qty: 1 };
    expect(() => computeQuote({ ...base, selections: [dup, dup] })).toThrow(/twice/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "kit", qty: 0 }] })).toThrow(/at least 1/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "kit", qty: 1.5 }] })).toThrow(/whole numbers/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "kit", qty: 3 }] })).toThrow(/at most 2/);
    expect(() => computeQuote({ ...base, selections: [{ addonId: "lunch", teamMemberId: "m1", qty: 2 }] })).toThrow(/at most 1/);
  });

  it("refuses more units than remain in stock across members", () => {
    const sel = members.map((m) => ({ addonId: "tee", teamMemberId: m.id, qty: 1 }));
    expect(() => computeQuote({ track: perTeam, members, addons: [tshirt], selections: sel })).toThrow(/sold out/);
    expect(computeQuote({ track: perTeam, members, addons: [tshirt], selections: sel.slice(0, 2) }).stockDemand).toEqual({ tee: 2 });
  });
});

describe("GST and formatting", () => {
  it("rounds GST half-up to the nearest paisa", () => {
    expect(gstOn(1, 18)).toBe(0); // 0.18 → 0
    expect(gstOn(3, 18)).toBe(1); // 0.54 → 1
    expect(gstOn(250, 18)).toBe(45);
    expect(gstOn(99_999, 0)).toBe(0);
  });

  it("formats rupees in Indian grouping", () => {
    expect(formatINR(118_000)).toBe("₹1,180");
    expect(formatINR(12_345_678)).toBe("₹1,23,456.78");
  });
});
