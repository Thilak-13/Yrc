import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  addons,
  entitlements,
  invoiceNumberSeq,
  orderItems,
  orders,
  teamMembers,
  teams,
  tracks,
} from "@/db/schema";
import { computeQuote, PricingError, type AddonSelection, type Quote } from "./pricing";
import { paymentsMode, razorpay } from "./razorpay";
import { cancelOpenOrders, cancelOrders, reserveStock, type Tx } from "./stock";

export class CheckoutError extends Error {}

/** Loads everything the pricing engine needs for a team, from the database (never from the browser). */
export async function loadPricingContext(tx: Tx, teamId: string) {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw new CheckoutError("Team not found.");
  const [track] = await tx.select().from(tracks).where(eq(tracks.id, team.trackId));
  const members = await tx
    .select({ id: teamMembers.id, fullName: teamMembers.fullName })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(sql`${teamMembers.isLeader} desc`, teamMembers.createdAt);
  const offered = await tx
    .select()
    .from(addons)
    .where(and(eq(addons.isActive, true), or(isNull(addons.trackId), eq(addons.trackId, team.trackId))))
    .orderBy(addons.category, addons.name);
  return { team, track, members, addons: offered };
}

export type StartedCheckout = {
  orderId: string;
  razorpayOrderId: string;
  amountPaise: number;
  quote: Quote;
  mode: "razorpay" | "simulated";
};

/**
 * Prices the cart on the server, reserves limited stock, records a CREATED order and opens a
 * Razorpay order for exactly that amount. Any earlier unpaid order for the team is cancelled.
 */
export async function startCheckout(leaderUserId: string, selections: AddonSelection[]): Promise<StartedCheckout> {
  const mode = paymentsMode();
  if (mode === "disabled") throw new CheckoutError("Online payment isn't available yet. Please try again later.");

  const { order, quote, team } = await db.transaction(async (tx) => {
    const [team] = await tx.select().from(teams).where(eq(teams.leaderId, leaderUserId)).for("update");
    if (!team) throw new CheckoutError("Only the team lead can pay for the team.");
    if (team.paymentStatus !== "UNPAID") throw new CheckoutError("This team has already paid.");

    await cancelOpenOrders(tx, team.id);
    const ctx = await loadPricingContext(tx, team.id);

    let quote: Quote;
    try {
      quote = computeQuote({ track: ctx.track, members: ctx.members, addons: ctx.addons, selections });
    } catch (e) {
      if (e instanceof PricingError) throw new CheckoutError(e.message);
      throw e;
    }
    if (!(await reserveStock(tx, quote.stockDemand))) {
      throw new CheckoutError("Some add-ons just sold out. Please review your selection.");
    }

    const [order] = await tx
      .insert(orders)
      .values({
        teamId: team.id,
        payerUserId: leaderUserId,
        subtotalPaise: quote.subtotalPaise,
        gstPaise: quote.gstPaise,
        totalPaise: quote.totalPaise,
      })
      .returning();
    await tx.insert(orderItems).values(quote.lines.map((l) => ({ ...l, orderId: order.id })));
    return { order, quote, team };
  });

  let razorpayOrderId: string;
  try {
    razorpayOrderId =
      mode === "simulated"
        ? `sim_order_${order.id.replaceAll("-", "").slice(0, 14)}`
        : (
            await razorpay().orders.create({
              amount: order.totalPaise,
              currency: "INR",
              receipt: order.id.slice(0, 40),
              notes: { orderId: order.id, teamCode: team.teamCode },
            })
          ).id;
  } catch (e) {
    await db.transaction((tx) => cancelOrders(tx, [order.id]));
    console.error("Razorpay order creation failed", e);
    throw new CheckoutError("We couldn't reach the payment gateway. Please try again in a minute.");
  }
  await db.update(orders).set({ razorpayOrderId }).where(eq(orders.id, order.id));
  return { orderId: order.id, razorpayOrderId, amountPaise: order.totalPaise, quote, mode };
}

export type FulfilResult =
  | { status: "fulfilled"; orderId: string }
  | { status: "already_paid"; orderId: string }
  | { status: "unknown_order" };

/**
 * Idempotently marks an order PAID and issues the team's entitlements. Safe to call from the
 * checkout callback, the webhook worker, and retries — only the first call has any effect.
 */
export async function fulfilOrder(p: { razorpayOrderId: string; razorpayPaymentId: string }): Promise<FulfilResult> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.razorpayOrderId, p.razorpayOrderId)).for("update");
    if (!order) return { status: "unknown_order" as const };
    if (order.status === "PAID") return { status: "already_paid" as const, orderId: order.id };

    const lines = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));

    if (order.status !== "CREATED") {
      // Paid after we expired/cancelled it: money has been taken, so honour it. Re-take stock
      // without going negative; any oversell is tiny and logged for the organisers.
      for (const l of lines) {
        if (!l.addonId) continue;
        const [a] = await tx
          .update(addons)
          .set({ stockRemaining: sql`greatest(${addons.stockRemaining} - ${l.quantity}, 0)` })
          .where(and(eq(addons.id, l.addonId), sql`${addons.stockRemaining} is not null`))
          .returning({ left: addons.stockRemaining });
        if (a && a.left === 0) console.warn(`[billing] late payment on ${order.id} may oversell add-on ${l.addonId}`);
      }
    }

    const [team] = await tx.select().from(teams).where(eq(teams.id, order.teamId)).for("update");
    if (team.paymentStatus === "PAID") {
      console.warn(`[billing] team ${team.teamCode} paid twice (order ${order.id}); refund the duplicate manually.`);
    }

    const [{ n }] = await tx.execute<{ n: string }>(sql`select nextval(${invoiceNumberSeq.seqName}) as n`).then((r) => r.rows);
    await tx
      .update(orders)
      .set({
        status: "PAID",
        razorpayPaymentId: p.razorpayPaymentId,
        paidAt: new Date(),
        invoiceNumber: `YRC27-RCPT-${String(n).padStart(5, "0")}`,
      })
      .where(eq(orders.id, order.id));
    await tx.update(teams).set({ paymentStatus: "PAID" }).where(eq(teams.id, team.id));
    await tx.update(teamMembers).set({ paymentStatus: "PAID" }).where(eq(teamMembers.teamId, team.id));

    const members = await tx.select({ id: teamMembers.id }).from(teamMembers).where(eq(teamMembers.teamId, team.id));
    const addonRows = await tx.select({ id: addons.id, type: addons.entitlementType }).from(addons);
    const typeOf = new Map(addonRows.map((a) => [a.id, a.type]));
    const grants = [
      ...members.map((m) => ({ teamMemberId: m.id, orderId: order.id, entitlementType: "GATE_CHECKIN" as const })),
      ...lines.flatMap((l) => {
        const type = l.addonId ? typeOf.get(l.addonId) : null;
        return type && l.teamMemberId ? [{ teamMemberId: l.teamMemberId, orderId: order.id, entitlementType: type }] : [];
      }),
    ];
    if (grants.length) await tx.insert(entitlements).values(grants).onConflictDoNothing();

    return { status: "fulfilled" as const, orderId: order.id };
  });
}

/** Handles a failed payment: an unpaid order is cancelled and its stock released. */
export async function markPaymentFailed(razorpayOrderId: string) {
  return db.transaction(async (tx) => {
    const [order] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.razorpayOrderId, razorpayOrderId));
    return order ? cancelOrders(tx, [order.id]) : 0;
  });
}

/** Cancels CREATED orders older than `olderThanMinutes`, returning their reserved stock. */
export async function releaseStaleOrders(olderThanMinutes = 30) {
  return db.transaction(async (tx) => {
    const stale = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, "CREATED"), lt(orders.createdAt, new Date(Date.now() - olderThanMinutes * 60_000))));
    return cancelOrders(
      tx,
      stale.map((s) => s.id),
    );
  });
}
