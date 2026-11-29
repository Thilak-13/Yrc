import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgTransaction } from "drizzle-orm/pg-core";
import { addons, orderItems, orders } from "@/db/schema";
import type * as schema from "@/db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Tx = PgTransaction<any, typeof schema, any> | NodePgDatabase<typeof schema>;

/** Atomically reserves stock for limited add-ons. Returns false (and reserves nothing) if any is short. */
export async function reserveStock(tx: Tx, demand: Record<string, number>): Promise<boolean> {
  for (const [addonId, qty] of Object.entries(demand)) {
    const updated = await tx
      .update(addons)
      .set({ stockRemaining: sql`${addons.stockRemaining} - ${qty}` })
      .where(and(eq(addons.id, addonId), isNotNull(addons.stockRemaining), gte(addons.stockRemaining, qty)))
      .returning({ id: addons.id });
    if (updated.length === 0) return false; // caller rolls back the transaction
  }
  return true;
}

/** Returns reserved stock for an order's limited add-ons. */
export async function releaseStockForOrder(tx: Tx, orderId: string) {
  const lines = await tx
    .select({ addonId: orderItems.addonId, qty: orderItems.quantity })
    .from(orderItems)
    .where(and(eq(orderItems.orderId, orderId), isNotNull(orderItems.addonId)));
  for (const line of lines) {
    await tx
      .update(addons)
      .set({ stockRemaining: sql`${addons.stockRemaining} + ${line.qty}` })
      .where(and(eq(addons.id, line.addonId!), isNotNull(addons.stockRemaining)));
  }
}

/** Marks a team's unpaid (CREATED) orders FAILED and releases their stock. Returns how many were cancelled. */
export async function cancelOpenOrders(tx: Tx, teamId: string): Promise<number> {
  const open = await tx
    .update(orders)
    .set({ status: "FAILED" })
    .where(and(eq(orders.teamId, teamId), eq(orders.status, "CREATED")))
    .returning({ id: orders.id });
  for (const o of open) await releaseStockForOrder(tx, o.id);
  return open.length;
}

/** Same as cancelOpenOrders, for a specific set of order ids (used by the stale-order sweeper). */
export async function cancelOrders(tx: Tx, orderIds: string[]) {
  if (!orderIds.length) return 0;
  const cancelled = await tx
    .update(orders)
    .set({ status: "FAILED" })
    .where(and(inArray(orders.id, orderIds), eq(orders.status, "CREATED")))
    .returning({ id: orders.id });
  for (const o of cancelled) await releaseStockForOrder(tx, o.id);
  return cancelled.length;
}
