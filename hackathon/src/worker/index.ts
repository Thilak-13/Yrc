/**
 * Background worker: Razorpay events, emails and maintenance. Run alongside the web app:
 *   pnpm worker            (dev, reads .env.local)
 *   node dist/worker.js    (production image)
 */
import { Worker, type Job } from "bullmq";
import { processRazorpayEvent } from "@/lib/billing/process-event";
import { releaseStaleOrders } from "@/lib/billing/checkout";
import { sendEmailJob } from "@/lib/notifications";
import { getQueue, queueConnection, QUEUES, type EmailJob, type RazorpayEventJob } from "@/lib/queue";
import { verifyClosedRoundRepos, verifySubmissionRepo } from "@/lib/submissions/verify";
import { purgeExpiredEventData } from "@/lib/retention";

const connection = queueConnection();
if (!connection) {
  console.error("VALKEY_URL is not set; the worker has nothing to do.");
  process.exit(1);
}

const workers = [
  new Worker<RazorpayEventJob>(QUEUES.razorpay, async (job) => processRazorpayEvent(job.data), { connection, concurrency: 4 }),
  new Worker<EmailJob>(QUEUES.email, async (job) => sendEmailJob(job.data), { connection, concurrency: 2 }),
  new Worker(QUEUES.maintenance, maintenance, { connection }),
];

async function maintenance(job: Job) {
  switch (job.name) {
    case "purge-expired-event-data":
      return purgeExpiredEventData();
    case "verify-repo":
      return { repoCheck: await verifySubmissionRepo((job.data as { submissionId: string }).submissionId) };
    case "verify-repos":
      return verifyClosedRoundRepos();
    default:
      return { releasedStaleOrders: await releaseStaleOrders(30) };
  }
}

for (const w of workers) {
  w.on("failed", (job, err) => console.error(`[worker] ${w.name} job ${job?.id} failed:`, err.message));
  w.on("completed", (job, result) => console.info(`[worker] ${w.name} job ${job.id} done`, result ?? ""));
}

// Sweep abandoned checkouts every 10 minutes so reserved stock returns to the pool, and record
// repositories' head commits soon after each code freeze.
const maintenanceQueue = getQueue(QUEUES.maintenance)!;
void Promise.all([
  maintenanceQueue.upsertJobScheduler("release-stale-orders", { every: 10 * 60_000 }, { name: "release-stale-orders" }),
  maintenanceQueue.upsertJobScheduler("verify-repos", { every: 2 * 60_000 }, { name: "verify-repos" }),
  maintenanceQueue.upsertJobScheduler("purge-expired-event-data", { every: 24 * 60 * 60_000 }, { name: "purge-expired-event-data" }),
]).then(() => console.info("[worker] running:", workers.map((w) => w.name).join(", ")));

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
