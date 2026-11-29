import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, teamMembers, teams, tracks } from "@/db/schema";

export async function getInvoiceData(orderId: string) {
  const [row] = await db
    .select({ order: orders, team: teams, track: tracks })
    .from(orders)
    .innerJoin(teams, eq(teams.id, orders.teamId))
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .where(eq(orders.id, orderId));
  if (!row) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  const [leader] = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.teamId, row.team.id))
    .then((ms) => ms.filter((m) => m.isLeader));
  return { ...row, items, leader };
}

export type InvoiceData = NonNullable<Awaited<ReturnType<typeof getInvoiceData>>>;
