import { cacheLife } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tracks } from "@/db/schema";

/** Public, non-personal data for the landing page, cached on the server for 5 minutes. */
export async function getPublicTracks() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return db
    .select({
      slug: tracks.slug,
      name: tracks.name,
      description: tracks.description,
      pricingMode: tracks.pricingMode,
      basePricePaise: tracks.basePricePaise,
      gstPercent: tracks.gstPercent,
      minTeamSize: tracks.minTeamSize,
      maxTeamSize: tracks.maxTeamSize,
    })
    .from(tracks)
    .where(eq(tracks.isActive, true))
    .orderBy(asc(tracks.name));
}
