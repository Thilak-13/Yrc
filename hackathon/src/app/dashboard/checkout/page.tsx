import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { loadPricingContext } from "@/lib/billing/checkout";
import { paymentsMode } from "@/lib/billing/razorpay";
import { getUserAndTeam } from "@/lib/session-user";
import { CheckoutForm } from "./checkout-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Checkout" };

async function CheckoutContent() {
  const { user, team } = await getUserAndTeam();
  if (!team || team.leaderId !== user.id || team.paymentStatus !== "UNPAID") redirect("/dashboard");
  const ctx = await loadPricingContext(db, team.id);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">
          {team.name} <span className="font-mono text-sm text-muted-foreground">{team.teamCode}</span>
        </h2>
        <Link href="/dashboard" className="text-sm font-semibold text-muted-foreground hover:text-foreground">
          ← Back to dashboard
        </Link>
      </div>
      <CheckoutForm
        track={ctx.track}
        members={ctx.members}
        addons={ctx.addons.map((a) => ({ ...a, description: a.description }))}
        mode={paymentsMode()}
      />
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function CheckoutPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CheckoutContent />
    </Suspense>
  );
}
