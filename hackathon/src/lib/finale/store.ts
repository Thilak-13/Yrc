import { getValkey } from "@/lib/valkey";
import { finaleSchema, initialFinale, type FinaleState } from "./state";

const KEY = "yrc27:finale";
export async function readFinale(): Promise<FinaleState> {
  const client = getValkey();
  if (!client) throw new Error("Live finale requires VALKEY_URL.");
  const raw = await client.get(KEY);
  return raw ? finaleSchema.parse(JSON.parse(raw)) : structuredClone(initialFinale);
}

export async function saveFinale(expectedRevision: number, state: FinaleState): Promise<boolean> {
  const client = getValkey();
  if (!client) throw new Error("Live finale requires VALKEY_URL.");
  // Compare and write atomically so two organisers cannot advance the same queue slot.
  const result = await client.eval(`
    local raw = redis.call('GET', KEYS[1])
    local revision = 0
    if raw then revision = cjson.decode(raw).revision end
    if revision ~= tonumber(ARGV[1]) then return 0 end
    redis.call('SET', KEYS[1], ARGV[2])
    return 1
  `, 1, KEY, expectedRevision, JSON.stringify(finaleSchema.parse(state)));
  return result === 1;
}
