/**
 * Background worker: Razorpay events, emails and maintenance. Run alongside the web app:
 *   pnpm worker            (dev, reads .env.local)
 *   node dist/worker.js    (production image)
 */
import { Worker } from "bullmq";
import { processRazorpayEvent } from "@/lib/billing/process-event";
import { releaseStaleOrders } from "@/lib/billing/checkout";
import { sendReceiptEmail } from "@/lib/billing/receipt-email";
import { getQueue, queueConnection, QUEUES, type EmailJob, type RazorpayEventJob } from "@/lib/queue";

const connection = queueConnection();
if (!connection) {
  console.error("VALKEY_URL is not set; the worker has nothing to do.");
  process.exit(1);
}

const workers = [
  new Worker<RazorpayEventJob>(QUEUES.razorpay, async (job) => processRazorpayEvent(job.data), { connection, concurrency: 4 }),
  new Worker<EmailJob>(QUEUES.email, async (job) => sendReceiptEmail(job.data.orderId), { connection, concurrency: 2 }),
  new Worker(QUEUES.maintenance, async () => ({ releasedStaleOrders: await releaseStaleOrders(30) }), { connection }),
];

for (const w of workers) {
  w.on("failed", (job, err) => console.error(`[worker] ${w.name} job ${job?.id} failed:`, err.message));
  w.on("completed", (job, result) => console.info(`[worker] ${w.name} job ${job.id} done`, result ?? ""));
}

// Sweep abandoned checkouts every 10 minutes so reserved stock returns to the pool.
void getQueue(QUEUES.maintenance)!
  .upsertJobScheduler("release-stale-orders", { every: 10 * 60_000 }, { name: "release-stale-orders" })
  .then(() => console.info("[worker] running:", workers.map((w) => w.name).join(", ")));

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
