import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { ADDONS, EVENT_SETTINGS, PROBLEM_STATEMENTS, ROUNDS, TRACKS } from "./seed-data";

type Database = NodePgDatabase<typeof schema>;

/**
 * Idempotent seed: safe to run repeatedly. Rows are matched on stable keys (slug / code /
 * track+order) and updated in place, so organiser edits to other rows are never wiped and
 * re-running never duplicates data. Live counters (stock, locked counts) are not reset.
 */
export async function seed(db: Database) {
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.eventSettings)
      .values({ id: 1, ...EVENT_SETTINGS })
      .onConflictDoUpdate({ target: schema.eventSettings.id, set: EVENT_SETTINGS });

    const trackIds = new Map<string, string>();
    for (const t of TRACKS) {
      const [row] = await tx
        .insert(schema.tracks)
        .values(t)
        .onConflictDoUpdate({ target: schema.tracks.slug, set: t })
        .returning({ id: schema.tracks.id });
      trackIds.set(t.slug, row.id);
    }

    for (const a of ADDONS) {
      const { stockRemaining, ...rest } = a;
      const values = { ...rest, trackId: null, maxQuantity: "maxQuantity" in a ? a.maxQuantity : 1 };
      await tx
        .insert(schema.addons)
        .values({ ...values, stockRemaining })
        .onConflictDoUpdate({ target: schema.addons.slug, set: values });
    }

    for (const p of PROBLEM_STATEMENTS) {
      const { trackSlug, ...rest } = p;
      const values = {
        ...rest,
        trackId: trackIds.get(trackSlug)!,
        descriptionMarkdown: `**[Placeholder]** ${p.title}. The full brief will be published by the organisers.`,
      };
      await tx
        .insert(schema.problemStatements)
        .values(values)
        .onConflictDoUpdate({ target: schema.problemStatements.code, set: values });
    }

    for (const trackId of trackIds.values()) {
      for (const r of ROUNDS) {
        await tx
          .insert(schema.rounds)
          .values({ ...r, trackId })
          .onConflictDoUpdate({ target: [schema.rounds.trackId, schema.rounds.orderIndex], set: r });
      }
    }
  });

  const [counts] = await db.execute<{ tracks: number; addons: number; problems: number; rounds: number }>(sql`
    select (select count(*)::int from tracks) as tracks, (select count(*)::int from addons) as addons,
           (select count(*)::int from problem_statements) as problems, (select count(*)::int from rounds) as rounds`).then((r) => r.rows);
  return counts;
}
