import Redis from "ioredis";

const globalForValkey = globalThis as unknown as { valkey?: Redis | null };

/** Shared Valkey (Redis-protocol) client, or null when VALKEY_URL is unset. */
export function getValkey(): Redis | null {
  if (globalForValkey.valkey !== undefined) return globalForValkey.valkey;
  const url = process.env.VALKEY_URL;
  const client = url ? new Redis(url, { maxRetriesPerRequest: 3, lazyConnect: false }) : null;
  globalForValkey.valkey = client;
  return client;
}
