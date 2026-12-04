"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { orders, teams } from "@/db/schema";
import { auth } from "@/lib/auth";
import { CheckoutError, fulfilOrder, startCheckout } from "@/lib/billing/checkout";
import { paymentsMode, verifyCheckoutSignature } from "@/lib/billing/razorpay";
import { notifySafely, queueReceiptEmail } from "@/lib/notifications";
import type { ActionResult } from "@/lib/teams/validation";

const selectionsSchema = z
  .array(
    z.object({
      addonId: z.string().uuid(),
      teamMemberId: z.string().uuid().nullable().optional(),
      qty: z.number().int().min(1).max(50),
    }),
  )
  .max(100);

async function currentUser() {
  return (await auth.api.getSession({ headers: await headers() }))?.user ?? null;
}

export type CheckoutSession = {
  mode: "razorpay" | "simulated";
  orderId: string;
  razorpayOrderId: string;
  amountPaise: number;
  keyId: string | null;
  teamCode: string;
  prefill: { name: string; email: string };
};

export async function beginCheckout(rawSelections: unknown): Promise<ActionResult<CheckoutSession>> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const parsed = selectionsSchema.safeParse(rawSelections);
  if (!parsed.success) return { ok: false, error: "Your cart couldn't be read. Please refresh and try again." };
  try {
    const started = await startCheckout(user.id, parsed.data);
    const [team] = await db.select({ teamCode: teams.teamCode }).from(teams).where(eq(teams.leaderId, user.id));
    return {
      ok: true,
      data: {
        mode: started.mode,
        orderId: started.orderId,
        razorpayOrderId: started.razorpayOrderId,
        amountPaise: started.amountPaise,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? null,
        teamCode: team.teamCode,
        prefill: { name: user.name, email: user.email },
      },
    };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    throw e;
  }
}

/** The leader may only confirm orders for their own team. */
async function ownOrder(userId: string, where: { razorpayOrderId?: string; orderId?: string }) {
  const [row] = await db
    .select({ id: orders.id, status: orders.status, razorpayOrderId: orders.razorpayOrderId })
    .from(orders)
    .innerJoin(teams, eq(teams.id, orders.teamId))
    .where(
      and(
        eq(teams.leaderId, userId),
        where.orderId ? eq(orders.id, where.orderId) : eq(orders.razorpayOrderId, where.razorpayOrderId ?? ""),
      ),
    );
  return row ?? null;
}

const confirmSchema = z.object({
  razorpayOrderId: z.string().min(1).max(64),
  razorpayPaymentId: z.string().min(1).max(64),
  razorpaySignature: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Synchronous confirmation after the Razorpay modal succeeds. The webhook remains authoritative. */
export async function confirmPayment(raw: unknown): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const parsed = confirmSchema.safeParse(raw);
  if (!parsed.success || !verifyCheckoutSignature(parsed.data)) {
    return { ok: false, error: "We couldn't verify this payment. If money was deducted, it will be confirmed automatically within a few minutes." };
  }
  if (!(await ownOrder(user.id, { razorpayOrderId: parsed.data.razorpayOrderId }))) return { ok: false, error: "Order not found." };
  const res = await fulfilOrder(parsed.data);
  if (res.status === "fulfilled" || res.status === "already_paid") await notifySafely("payment emails", () => queueReceiptEmail(res.orderId));
  return { ok: true };
}

/** DEVELOPMENT ONLY: completes a checkout without Razorpay when no keys are configured. */
export async function simulatePayment(orderId: string): Promise<ActionResult> {
  if (paymentsMode() !== "simulated") return { ok: false, error: "Simulated payments are disabled." };
  const user = await currentUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const order = await ownOrder(user.id, { orderId });
  if (!order?.razorpayOrderId || order.status !== "CREATED") return { ok: false, error: "Order not found." };
  const res = await fulfilOrder({ razorpayOrderId: order.razorpayOrderId, razorpayPaymentId: `sim_pay_${Date.now()}` });
  if (res.status === "fulfilled") await notifySafely("payment emails", () => queueReceiptEmail(res.orderId));
  return { ok: true };
}
