"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { computeQuote, formatINR, PricingError, type AddonSelection, type PricingAddon, type PricingMember, type PricingTrack } from "@/lib/billing/pricing";
import { beginCheckout, confirmPayment, simulatePayment, type CheckoutSession } from "./actions";

type Addon = PricingAddon & { category: string; description: string };

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open(): void; on(event: string, cb: (r: { error?: { description?: string } }) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

// Razorpay's checkout must load from Razorpay's own servers (an accepted exception to the no-CDN rule).
function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay checkout."));
    document.body.appendChild(s);
  });
}

const CATEGORY_LABEL: Record<string, string> = { FOOD: "Meals", BOARDING: "Stay", MERCH: "Merch", HARDWARE: "Hardware" };

export function CheckoutForm({
  track,
  members,
  addons,
  mode,
}: {
  track: PricingTrack;
  members: PricingMember[];
  addons: Addon[];
  mode: "razorpay" | "simulated" | "disabled";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<Record<string, boolean>>({}); // `${addonId}:${memberId}`
  const [teamQty, setTeamQty] = useState<Record<string, number>>({});

  const memberAddons = addons.filter((a) => a.scope === "PER_MEMBER");
  const teamAddons = addons.filter((a) => a.scope === "PER_TEAM");

  const selections: AddonSelection[] = useMemo(
    () => [
      ...Object.entries(picked)
        .filter(([, on]) => on)
        .map(([key]) => {
          const [addonId, teamMemberId] = key.split(":");
          return { addonId, teamMemberId, qty: 1 };
        }),
      ...Object.entries(teamQty)
        .filter(([, q]) => q > 0)
        .map(([addonId, qty]) => ({ addonId, qty })),
    ],
    [picked, teamQty],
  );

  const { quote, error } = useMemo(() => {
    try {
      return { quote: computeQuote({ track, members, addons, selections }), error: null };
    } catch (e) {
      return { quote: null, error: e instanceof PricingError ? e.message : "Something went wrong." };
    }
  }, [track, members, addons, selections]);

  const toggleAllForMember = (memberId: string, on: boolean) =>
    setPicked((p) => {
      const next = { ...p };
      for (const a of memberAddons.filter((x) => x.category === "FOOD")) next[`${a.id}:${memberId}`] = on;
      return next;
    });

  function done() {
    toast.success("Payment received — your team is registered!");
    router.push("/dashboard?paid=1");
    router.refresh();
  }

  function pay() {
    startTransition(async () => {
      const res = await beginCheckout(selections);
      if (!res.ok) return void toast.error(res.error);
      const s = res.data!;
      if (s.mode === "simulated") return void (await runSimulated(s));
      await runRazorpay(s);
    });
  }

  async function runSimulated(s: CheckoutSession) {
    const r = await simulatePayment(s.orderId);
    if (!r.ok) return void toast.error(r.error);
    done();
  }

  async function runRazorpay(s: CheckoutSession) {
    try {
      await loadRazorpay();
    } catch (e) {
      return void toast.error((e as Error).message);
    }
    await new Promise<void>((resolve) => {
      const rzp = new window.Razorpay!({
        key: s.keyId,
        order_id: s.razorpayOrderId,
        amount: s.amountPaise,
        currency: "INR",
        name: "YRC Hackathon 2027",
        description: `Team registration ${s.teamCode}`,
        image: `${window.location.origin}/yrc-logo.png`,
        prefill: s.prefill,
        notes: { teamCode: s.teamCode },
        theme: { color: "#6a0815" },
        timeout: 900,
        handler: async (r: RazorpayResponse) => {
          const v = await confirmPayment({
            razorpayOrderId: r.razorpay_order_id,
            razorpayPaymentId: r.razorpay_payment_id,
            razorpaySignature: r.razorpay_signature,
          });
          if (v.ok) done();
          else toast.error(v.error);
          resolve();
        },
        modal: { ondismiss: () => (toast.info("Payment cancelled. You can try again any time."), resolve()) },
      });
      rzp.on("payment.failed", (r) => toast.error(r.error?.description ?? "Payment failed. Please try again."));
      rzp.open();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="grid gap-6">
        {memberAddons.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Meals, stay &amp; merch</CardTitle>
              <CardDescription>It&apos;s a 24-hour event — choose what each member needs.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              {members.map((m) => (
                <fieldset key={m.id} className="rounded-xl border p-4" data-testid="member-addons">
                  <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-bold">
                    {m.fullName}
                  </legend>
                  <div className="mb-3 flex gap-3 text-xs">
                    <button type="button" className="font-semibold text-yrc-crimson hover:underline" onClick={() => toggleAllForMember(m.id, true)}>
                      All meals
                    </button>
                    <button type="button" className="font-semibold text-muted-foreground hover:underline" onClick={() => toggleAllForMember(m.id, false)}>
                      No meals
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {memberAddons.map((a) => {
                      const key = `${a.id}:${m.id}`;
                      const soldOut = a.stockRemaining === 0;
                      return (
                        <label key={key} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm has-checked:border-yrc-maroon has-checked:bg-accent">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="size-4 accent-yrc-maroon"
                              checked={!!picked[key]}
                              disabled={soldOut}
                              onChange={(e) => setPicked({ ...picked, [key]: e.target.checked })}
                              aria-label={`${a.name} for ${m.fullName}`}
                            />
                            <span>
                              {a.name}
                              <span className="block text-[11px] text-muted-foreground">
                                {CATEGORY_LABEL[a.category]}
                                {soldOut ? " · Sold out" : a.stockRemaining !== null ? ` · ${a.stockRemaining} left` : ""}
                              </span>
                            </span>
                          </span>
                          <span className="font-semibold">{formatINR(a.pricePaise)}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </CardContent>
          </Card>
        )}

        {teamAddons.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>For the whole team</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {teamAddons.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                  <span>
                    {a.name}
                    <span className="block text-[11px] text-muted-foreground">
                      {formatINR(a.pricePaise)} each{a.stockRemaining !== null ? ` · ${a.stockRemaining} left` : ""}
                    </span>
                  </span>
                  <select
                    aria-label={`Quantity of ${a.name}`}
                    className="h-9 rounded-lg border border-input bg-background px-2"
                    value={teamQty[a.id] ?? 0}
                    onChange={(e) => setTeamQty({ ...teamQty, [a.id]: Number(e.target.value) })}
                  >
                    {Array.from({ length: Math.min(a.maxQuantity, a.stockRemaining ?? a.maxQuantity) + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="h-fit lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle>Order summary</CardTitle>
          <CardDescription>Prices are confirmed by our server before payment.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {quote ? (
            <>
              <ul className="grid gap-2 text-sm" data-testid="quote-lines">
                {quote.lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">
                      {l.description}
                      {l.quantity > 1 && ` × ${l.quantity}`}
                    </span>
                    <span className="shrink-0 font-medium">{formatINR(l.lineTotalPaise)}</span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-1 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(quote.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST ({quote.gstPercent}%)</span>
                  <span>{formatINR(quote.gstPaise)}</span>
                </div>
                <div className="mt-1 flex justify-between text-lg font-extrabold text-yrc-maroon">
                  <span>Total</span>
                  <span data-testid="quote-total">{formatINR(quote.totalPaise)}</span>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-destructive">{error}</p>
          )}
          {mode === "simulated" && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Development mode:</strong> Razorpay keys aren&apos;t set, so payment is simulated. No money moves.
            </p>
          )}
          <Button size="lg" className="h-12 text-base font-black" disabled={!quote || pending || mode === "disabled"} onClick={pay}>
            {mode === "disabled" ? "Payments open soon" : pending ? "Processing…" : quote ? `Pay ${formatINR(quote.totalPaise)}` : "Pay"}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">UPI, cards and netbanking via Razorpay · secure in-page checkout</p>
        </CardContent>
      </Card>
    </div>
  );
}
