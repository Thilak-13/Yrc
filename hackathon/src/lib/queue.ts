import { Queue } from "bullmq";

export const QUEUES = { razorpay: "razorpay-events", email: "emails", maintenance: "maintenance" } as const;

export type RazorpayEventJob = { event: string; razorpayOrderId: string; razorpayPaymentId?: string };
export type EmailJob =
  | { kind: "receipt"; orderId: string }
  | { kind: "team-invite"; teamId: string; memberIds: string[] }
  | { kind: "team-confirmed"; orderId: string }
  | { kind: "round-result"; roundId: string; teamId: string; advanced: boolean };

/** BullMQ needs its own connection settings (no per-request retry limit). */
export function queueConnection() {
  const url = process.env.VALKEY_URL;
  if (!url) return null;
  const u = new URL(url);
  const database = u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0;
  if (!["redis:", "rediss:"].includes(u.protocol) || !Number.isInteger(database) || database < 0) {
    throw new Error("VALKEY_URL must be a Redis URL with a non-negative database number.");
  }
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: database,
    ...(u.protocol === "rediss:" ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}

const globalQueues = globalThis as unknown as { queues?: Map<string, Queue> };

export function getQueue(name: string): Queue | null {
  const connection = queueConnection();
  if (!connection) return null;
  globalQueues.queues ??= new Map();
  let q = globalQueues.queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection,
      defaultJobOptions: { attempts: 8, backoff: { type: "exponential", delay: 5_000 }, removeOnComplete: 1000, removeOnFail: 5000 },
    });
    globalQueues.queues.set(name, q);
  }
  return q;
}
