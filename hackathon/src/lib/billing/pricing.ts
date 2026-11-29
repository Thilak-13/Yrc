/**
 * Server-authoritative pricing engine. All amounts are integer paise (₹1 = 100 paise).
 * The browser may call the same function to preview a total, but the server always
 * recomputes from database rows before creating a Razorpay order.
 */

export type PricingTrack = {
  id: string;
  name: string;
  pricingMode: "PER_TEAM" | "PER_MEMBER";
  basePricePaise: number;
  gstPercent: number;
  minTeamSize: number;
  maxTeamSize: number;
};

export type PricingAddon = {
  id: string;
  name: string;
  scope: "PER_MEMBER" | "PER_TEAM";
  pricePaise: number;
  maxQuantity: number;
  stockRemaining: number | null;
  isActive: boolean;
  trackId: string | null;
};

export type PricingMember = { id: string; fullName: string };

export type AddonSelection = { addonId: string; teamMemberId?: string | null; qty: number };

export type QuoteLine = {
  itemType: "BASE_REGISTRATION" | "ADDON";
  addonId: string | null;
  teamMemberId: string | null;
  description: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotalPaise: number;
  gstPercent: number;
  gstPaise: number;
  totalPaise: number;
  /** Units requested per stock-limited add-on, for reservation. */
  stockDemand: Record<string, number>;
};

export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}

const isInt = (n: number) => Number.isSafeInteger(n);

/** GST on the whole subtotal, rounded half-up to the nearest paisa. */
export function gstOn(subtotalPaise: number, gstPercent: number): number {
  return Math.floor((subtotalPaise * gstPercent + 50) / 100);
}

export function computeQuote(input: {
  track: PricingTrack;
  members: PricingMember[];
  addons: PricingAddon[];
  selections: AddonSelection[];
}): Quote {
  const { track, members, addons, selections } = input;
  const size = members.length;

  if (size < track.minTeamSize || size > track.maxTeamSize) {
    throw new PricingError(`${track.name} needs ${track.minTeamSize}–${track.maxTeamSize} members; this team has ${size}.`);
  }
  if (!isInt(track.basePricePaise) || track.basePricePaise < 0) throw new PricingError("Invalid base price.");

  const lines: QuoteLine[] = [];
  const baseQty = track.pricingMode === "PER_MEMBER" ? size : 1;
  lines.push({
    itemType: "BASE_REGISTRATION",
    addonId: null,
    teamMemberId: null,
    description:
      track.pricingMode === "PER_MEMBER"
        ? `${track.name} registration (per member)`
        : `${track.name} registration (per team)`,
    quantity: baseQty,
    unitPricePaise: track.basePricePaise,
    lineTotalPaise: baseQty * track.basePricePaise,
  });

  const addonById = new Map(addons.map((a) => [a.id, a]));
  const memberById = new Map(members.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const stockDemand: Record<string, number> = {};

  for (const sel of selections) {
    if (!isInt(sel.qty) || sel.qty < 1) throw new PricingError("Quantities must be whole numbers of at least 1.");
    const addon = addonById.get(sel.addonId);
    if (!addon || !addon.isActive) throw new PricingError("One of the selected add-ons is not available.");
    if (addon.trackId && addon.trackId !== track.id) throw new PricingError(`${addon.name} is not offered on ${track.name}.`);
    if (sel.qty > addon.maxQuantity) throw new PricingError(`${addon.name}: at most ${addon.maxQuantity} allowed.`);

    let memberId: string | null = null;
    let description = addon.name;
    if (addon.scope === "PER_MEMBER") {
      const member = sel.teamMemberId ? memberById.get(sel.teamMemberId) : undefined;
      if (!member) throw new PricingError(`${addon.name} must be chosen for a specific team member.`);
      memberId = member.id;
      description = `${addon.name} — ${member.fullName}`;
    } else if (sel.teamMemberId) {
      throw new PricingError(`${addon.name} is a team add-on and can't be assigned to one member.`);
    }

    const key = `${addon.id}:${memberId ?? "team"}`;
    if (seen.has(key)) throw new PricingError(`${description} was selected twice.`);
    seen.add(key);

    if (addon.stockRemaining !== null) {
      stockDemand[addon.id] = (stockDemand[addon.id] ?? 0) + sel.qty;
      if (stockDemand[addon.id] > addon.stockRemaining) throw new PricingError(`${addon.name} is sold out or has too few left.`);
    }

    lines.push({
      itemType: "ADDON",
      addonId: addon.id,
      teamMemberId: memberId,
      description,
      quantity: sel.qty,
      unitPricePaise: addon.pricePaise,
      lineTotalPaise: sel.qty * addon.pricePaise,
    });
  }

  const subtotalPaise = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const gstPaise = gstOn(subtotalPaise, track.gstPercent);
  return { lines, subtotalPaise, gstPercent: track.gstPercent, gstPaise, totalPaise: subtotalPaise + gstPaise, stockDemand };
}

export function formatINR(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
}
