import { fulfilOrder, markPaymentFailed } from "./checkout";
import { queueReceiptEmail } from "@/lib/notifications";
import type { RazorpayEventJob } from "@/lib/queue";

/** The single place Razorpay events are acted on — called by the BullMQ worker (or inline without Valkey). */
export async function processRazorpayEvent(job: RazorpayEventJob) {
  switch (job.event) {
    case "payment.captured":
    case "order.paid": {
      if (!job.razorpayPaymentId) throw new Error(`${job.event} without a payment id`);
      const res = await fulfilOrder({ razorpayOrderId: job.razorpayOrderId, razorpayPaymentId: job.razorpayPaymentId });
      // Retry notification scheduling even when a previous attempt already committed payment.
      if (res.status === "fulfilled" || res.status === "already_paid") await queueReceiptEmail(res.orderId);
      if (res.status === "unknown_order") console.warn(`[webhook] ${job.event} for unknown order ${job.razorpayOrderId}`);
      return res.status;
    }
    case "payment.failed":
      await markPaymentFailed(job.razorpayOrderId);
      return "failed";
    default:
      return "ignored";
  }
}
