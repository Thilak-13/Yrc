import { NextResponse } from "next/server";
import { processRazorpayEvent } from "@/lib/billing/process-event";
import { verifyWebhookSignature } from "@/lib/billing/razorpay";
import { getQueue, QUEUES, type RazorpayEventJob } from "@/lib/queue";

const HANDLED = new Set(["payment.captured", "order.paid", "payment.failed"]);

/** Authoritative Razorpay webhook: verify signature on the raw body, enqueue, acknowledge fast. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  let body: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } }; order?: { entity?: { id?: string } } } };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const event = body.event ?? "";
  if (!HANDLED.has(event)) return NextResponse.json({ ok: true, ignored: event });

  const payment = body.payload?.payment?.entity;
  const razorpayOrderId = payment?.order_id ?? body.payload?.order?.entity?.id;
  if (!razorpayOrderId) return NextResponse.json({ ok: true, ignored: "no order id" });

  const job: RazorpayEventJob = { event, razorpayOrderId, razorpayPaymentId: payment?.id };
  const eventId = req.headers.get("x-razorpay-event-id") ?? `${event}:${razorpayOrderId}:${payment?.id ?? ""}`;
  const queue = getQueue(QUEUES.razorpay);
  if (queue) {
    // jobId de-duplicates Razorpay's retries of the same event.
    await queue.add(event, job, { jobId: eventId.replaceAll(":", "_") });
  } else {
    await processRazorpayEvent(job);
  }
  return NextResponse.json({ ok: true });
}
