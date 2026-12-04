import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { account, entitlements, evaluations, eventSettings, orders, session, submissions, teamMembers, teams, user, verification } from "@/db/schema";
import { deleteObjectStrict } from "@/lib/storage";
import { getValkey } from "@/lib/valkey";

/** Runs daily; retains payment amounts/references and anonymised judging statistics. */
export async function purgeExpiredEventData(now = new Date()) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(270130)`);
    const [event] = await tx.select().from(eventSettings).where(eq(eventSettings.id, 1)).for("update");
    if (!event || now.getTime() < event.endsAt.getTime() + 30 * 86_400_000) return { purged: false };

    const files = await tx.select({ deck: submissions.deckPdfKey, video: submissions.videoKey, code: submissions.codeZipKey }).from(submissions);
    const invoices = await tx.select({ key: orders.invoicePdfKey }).from(orders);
    const keys = new Set([...files.flatMap((f) => [f.deck, f.video, f.code]), ...invoices.map((f) => f.key)].filter((key): key is string => !!key));
    // Delete objects before clearing their references; a failure leaves keys available for retry.
    for (const key of keys) await deleteObjectStrict(key);

    const participants = await tx.select({ id: user.id }).from(user).where(eq(user.role, "PARTICIPANT"));
    const ids = participants.map((p) => p.id);
    if (ids.length) {
      const sessions = await tx.select({ token: session.token }).from(session).where(inArray(session.userId, ids));
      const cache = getValkey();
      if (cache) {
        for (const row of sessions) await cache.del(row.token);
        for (const id of ids) await cache.del(`active-sessions-${id}`);
      }
      await tx.delete(session).where(inArray(session.userId, ids));
      await tx.delete(account).where(inArray(account.userId, ids));
      await tx.update(user).set({ name: "Participant", email: sql`'participant-' || md5(${user.id}) || '@deleted.invalid'`, emailVerified: false, image: null, githubUsername: null }).where(inArray(user.id, ids));
    }
    await tx.delete(verification);
    await tx.update(teamMembers).set({ fullName: "Participant", email: sql`'member-' || ${teamMembers.id}::text || '@deleted.invalid'`, phone: null, institution: null, dietaryPref: null, tshirtSize: null, githubUsername: null });
    await tx.update(teams).set({ name: sql`${teams.teamCode}`, abstractText: null, showcaseConsent: false });
    await tx.update(submissions).set({ repoUrl: null, liveDemoUrl: null, deckUrl: null, videoUrl: null, deckPdfKey: null, videoKey: null, codeZipKey: null, notes: null });
    await tx.update(evaluations).set({ privateFeedback: null });
    await tx.update(orders).set({ invoicePdfKey: null });
    await tx.update(entitlements).set({ qrTokenHash: null });
    return { purged: true, participants: ids.length, objects: keys.size };
  });
}
