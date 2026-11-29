import { createHash } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { orders, teamMembers, teams, tracks } from "@/db/schema";
import { sendReceiptEmail } from "@/lib/billing/receipt-email";
import { renderEmail } from "@/lib/email-template";
import { formatEventDates } from "@/lib/event-format";
import { getEventSettings } from "@/lib/event-settings";
import { sendMail } from "@/lib/mailer";
import { getQueue, QUEUES, type EmailJob } from "@/lib/queue";

/**
 * Every email the platform sends, by journey moment:
 *   team-invite    → listed teammates who haven't signed in: "you've been added, here's your link"
 *   receipt        → team lead, once paid
 *   team-confirmed → the other members, once paid: "you're registered, here's your pass"
 * Jobs go through the BullMQ email queue (retried by the worker) or, without Valkey, are sent inline.
 */

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "";

export async function sendEmailJob(job: EmailJob) {
  switch (job.kind) {
    case "receipt":
      return sendReceiptEmail(job.orderId);
    case "team-invite":
      return sendTeamInvites(job.teamId, job.memberIds);
    case "team-confirmed":
      return sendTeamConfirmed(job.orderId);
  }
}

async function queueEmail(job: EmailJob, jobId: string) {
  const q = getQueue(QUEUES.email);
  if (q) await q.add(job.kind, job, { jobId }); // jobId de-duplicates repeats of the same moment
  else await sendEmailJob(job);
}

/** Called when a payment is fulfilled: receipt to the lead, confirmation to everyone else. */
export async function queueReceiptEmail(orderId: string) {
  await queueEmail({ kind: "receipt", orderId }, `receipt-${orderId}`);
  await queueEmail({ kind: "team-confirmed", orderId }, `team-confirmed-${orderId}`);
}

export async function queueTeamInvites(teamId: string, memberIds: string[]) {
  if (!memberIds.length) return;
  const key = createHash("sha256").update([...memberIds].sort().join(",")).digest("hex").slice(0, 16);
  await queueEmail({ kind: "team-invite", teamId, memberIds }, `team-invite-${teamId}-${key}`);
}

/** Best-effort wrapper for user actions: an email problem must never undo a registration. */
export async function notifySafely(what: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.error(`[notifications] couldn't queue ${what}:`, (e as Error).message);
  }
}

async function teamWithLead(teamId: string) {
  const [row] = await db
    .select({ team: teams, trackName: tracks.name })
    .from(teams)
    .innerJoin(tracks, eq(tracks.id, teams.trackId))
    .where(eq(teams.id, teamId));
  if (!row) return null;
  const [lead] = await db.select().from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.isLeader, true)));
  return { ...row, lead };
}

/** Invites listed teammates who haven't signed in yet (anyone who has is already on the team). */
export async function sendTeamInvites(teamId: string, memberIds: string[]) {
  const t = await teamWithLead(teamId);
  if (!t) return;
  const invitees = await db
    .select()
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), inArray(teamMembers.id, memberIds), isNull(teamMembers.userId), eq(teamMembers.isLeader, false)));
  const settings = await getEventSettings();
  const leadName = t.lead?.fullName ?? "Your team lead";
  for (const m of invitees) {
    const { html, text } = renderEmail({
      preheader: `${leadName} added you to ${t.team.name} for YRC Hackathon 2027`,
      heading: `${leadName} added you to their team`,
      paragraphs: [
        `You're on team ${t.team.name} (${t.team.teamCode}) for YRC Hackathon 2027, a 24-hour hackathon hosted by the Youth Red Cross at Easwari Engineering College on ${formatEventDates(settings.startsAt, settings.endsAt)}.`,
        `Track: ${t.trackName}.`,
        `Sign in with this email address (${m.email}) to see your team, check your details and, once your lead has paid, get your QR pass.`,
      ],
      cta: { label: "Open your invitation", url: `${appUrl()}/join/${t.team.inviteCode}` },
      footnote: "Weren't expecting this? You can ignore this email; nothing happens unless you sign in.",
    });
    await sendMail({ to: m.email, subject: `${leadName} added you to ${t.team.name} · YRC Hackathon 2027`, text, html });
  }
}

/** Once paid, tells every member other than the lead (who gets the receipt) that they're registered. */
export async function sendTeamConfirmed(orderId: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order || order.status !== "PAID") return;
  const t = await teamWithLead(order.teamId);
  if (!t) return;
  const settings = await getEventSettings();
  const members = await db.select().from(teamMembers).where(and(eq(teamMembers.teamId, order.teamId), eq(teamMembers.isLeader, false)));
  for (const m of members) {
    const { html, text } = renderEmail({
      preheader: `${t.team.name} is confirmed. Your QR pass is ready.`,
      heading: "You're registered for YRC Hackathon 2027",
      paragraphs: [
        `${t.lead?.fullName ?? "Your team lead"} has completed registration for team ${t.team.name} (${t.team.teamCode}).`,
        `See you on ${formatEventDates(settings.startsAt, settings.endsAt)} at ${settings.venue}. Your personal QR pass gets you through the gate and to your meals.`,
      ],
      cta: { label: "Open my QR pass", url: `${appUrl()}/dashboard/pass` },
      footnote: `Sign in with ${m.email} to open your pass.`,
    });
    await sendMail({ to: m.email, subject: `You're registered — ${t.team.name} · YRC Hackathon 2027`, text, html });
  }
}
