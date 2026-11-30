import { createHash } from "node:crypto";
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { orders, rounds, teamMembers, teams, tracks } from "@/db/schema";
import { sendReceiptEmail } from "@/lib/billing/receipt-email";
import { renderEmail } from "@/lib/email-template";
import { formatEventDates, formatISTDateTime } from "@/lib/event-format";
import { getEventSettings } from "@/lib/event-settings";
import { sendMail } from "@/lib/mailer";
import { firstName } from "@/lib/names";
import { getQueue, QUEUES, type EmailJob } from "@/lib/queue";

/**
 * Every email the platform sends, by journey moment:
 *   team-invite    → listed teammates who haven't signed in: "you've been added, here's your link"
 *   receipt        → team lead, once paid
 *   team-confirmed → the other members, once paid: "you're registered, here's your pass"
 *   round-result   → every member of a team that entered a round, when its shortlist is published
 *   certificate    → each recipient, when organisers issue certificates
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
    case "round-result":
      return sendRoundResult(job.roundId, job.teamId, job.advanced);
    case "certificate":
      return sendCertificateEmail(job.certificateId);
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

/** A round's result, to every member: through to the next round (or the finale), or a thank-you. */
export async function sendRoundResult(roundId: string, teamId: string, advanced: boolean) {
  const [round] = await db.select().from(rounds).where(eq(rounds.id, roundId));
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!round || !team) return;
  const [next] = await db
    .select()
    .from(rounds)
    .where(and(eq(rounds.trackId, round.trackId), gt(rounds.orderIndex, round.orderIndex)))
    .orderBy(asc(rounds.orderIndex))
    .limit(1);
  const members = await db.select().from(teamMembers).where(eq(teamMembers.teamId, teamId));
  for (const m of members) {
    const email = advanced
      ? renderEmail({
          preheader: next ? `You're through to ${next.name}.` : "You're in the grand finale.",
          heading: next ? `${team.name} is through to ${next.name}!` : `${team.name} is a finalist!`,
          paragraphs: [
            `Congratulations: the judges shortlisted your team in ${round.name}.`,
            next
              ? `${next.name} opens ${formatISTDateTime(next.opensAt)} IST and closes ${formatISTDateTime(next.closesAt)} IST. Anyone on the team can submit from the Submissions page.`
              : "You'll pitch live at the grand finale. The organisers will share your slot on the day.",
          ],
          cta: { label: next ? "Open Submissions" : "Open your dashboard", url: `${appUrl()}${next ? "/dashboard/submissions" : "/dashboard"}` },
          footnote: `Team ${team.teamCode}. Sign in with ${m.email}.`,
        })
      : renderEmail({
          preheader: `Your ${round.name} result.`,
          heading: "Thank you for building with us",
          paragraphs: [
            `${team.name} wasn't shortlisted in ${round.name} this time. Thank you for the work your team put in.`,
            "Your entries stay on your Submissions page, and we hope to see you at the next YRC event.",
          ],
          cta: { label: "See your entries", url: `${appUrl()}/dashboard/submissions` },
          footnote: `Team ${team.teamCode}.`,
        });
    const subject = advanced ? (next ? `You're through to ${next.name} · YRC Hackathon 2027` : "You're a finalist · YRC Hackathon 2027") : `Your ${round.name} result · YRC Hackathon 2027`;
    await sendMail({ to: m.email, subject, ...email });
  }
}

/** "Your certificate is ready", with the PDF and its public verification page. */
export async function sendCertificateEmail(certificateId: string) {
  const { CATEGORY_TITLE, certificateRecipient } = await import("@/lib/results/certificates");
  const found = await certificateRecipient(certificateId);
  if (!found?.email || found.cert.revokedAt) return;
  const { cert } = found;
  const title = CATEGORY_TITLE[cert.category];
  const { html, text } = renderEmail({
    preheader: `Your ${title.toLowerCase()} from YRC Hackathon 2027 is ready.`,
    heading: `Your certificate is ready, ${firstName(cert.recipientName)}`,
    paragraphs: [
      cert.category === "WINNER" && cert.awardTitle
        ? `Congratulations on ${cert.awardTitle} at YRC Hackathon 2027. Your ${title.toLowerCase()} is ready to download.`
        : `Thank you for being part of YRC Hackathon 2027. Your ${title.toLowerCase()} is ready to download.`,
      `Anyone can confirm it's genuine at ${appUrl()}/verify/${cert.certCode} (code ${cert.certCode}).`,
    ],
    cta: { label: "Download certificate", url: `${appUrl()}/api/certificates/${cert.certCode}` },
    footnote: "You can also add it to your LinkedIn profile from your dashboard.",
  });
  await sendMail({ to: found.email, subject: `Your certificate · YRC Hackathon 2027`, text, html });
}
