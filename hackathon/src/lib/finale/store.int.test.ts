import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { initialFinale } from "./state";

const fixture = vi.hoisted(() => ({ client: null as Redis | null }));
vi.mock("@/lib/valkey", () => ({ getValkey: () => fixture.client }));
import { readFinale, saveFinale } from "./store";

describe.skipIf(!process.env.TEST_VALKEY_URL)("finale store with real Valkey", () => {
  // Prefix every command, including Lua KEYS, so the suite only touches its own random key.
  fixture.client = process.env.TEST_VALKEY_URL ? new Redis(process.env.TEST_VALKEY_URL, { keyPrefix: `finale-test:${randomUUID()}:`, maxRetriesPerRequest: 1 }) : null;
  afterEach(async () => { await fixture.client?.del("yrc27:finale"); });
  afterAll(async () => { await fixture.client?.quit(); });

  it("starts empty and reads back persisted state", async () => {
    expect(await readFinale()).toEqual(initialFinale);
    const state = { ...initialFinale, revision: 1, queue: ["YRC27-001"] };
    expect(await saveFinale(0, state)).toBe(true);
    expect(await readFinale()).toEqual(state);
  });
  it("accepts only one simultaneous write at the same revision", async () => {
    const results = await Promise.all([
      saveFinale(0, { ...initialFinale, revision: 1, queue: ["YRC27-001"] }),
      saveFinale(0, { ...initialFinale, revision: 1, queue: ["YRC27-002"] }),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await readFinale()).revision).toBe(1);
    expect(await saveFinale(0, { ...initialFinale, revision: 1 })).toBe(false);
  });
  it("refuses corrupted state rather than displaying it", async () => {
    await fixture.client!.set("yrc27:finale", '{"revision":1}');
    await expect(readFinale()).rejects.toThrow();
  });
});
