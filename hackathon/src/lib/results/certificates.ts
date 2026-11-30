/**
 * Verifiable certificates. Issuing is idempotent (unique indexes per member, category and award),
 * so organisers can run it again after late changes. Each certificate keeps a snapshot of the
 * recipient's name, so verification still works after personal data is purged.
 */
import { randomInt } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { awards, certificates, entitlements, teamMembers, teams, user } from "@/db/schema";
import { getQueue, QUEUES } from "@/lib/queue";

export type CertificateCategory = "PARTICIPATION" | "FINALIST" | "WINNER" | "MENTOR" | "JUDGE";

export const CATEGORY_TITLE: Record<CertificateCategory, string> = {
  PARTICIPATION: "Certificate of Participation",
  FINALIST: "Certificate of Merit",
  WINNER: "Certificate of Excellence",
  MENTOR: "Certificate of Appreciation",
  JUDGE: "Certificate of Appreciation",
};

export const CATEGORY_LABEL: Record<CertificateCategory, string> = {
  PARTICIPATION: "Participant",
  FINALIST: "Finalist",
  WINNER: "Winner",
  MENTOR: "Mentor",
  JUDGE: "Judge",
};

/** No look-alikes (0/O, 1/I/L), so codes survive being read off paper: YRC27-K7Q2-M9XA. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newCertCode(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `YRC27-${part()}-${part()}`;
}
export const CERT_CODE_PATTERN = /^YRC27-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

export type IssueOptions = { participation: "checked-in" | "all-paid"; notify: boolean };
export type IssueResult = { created: number; byCategory: Record<CertificateCategory, number> };

type NewCert = typeof certificates.$inferInsert;

export async function issueCertificates(opts: IssueOptions, now = new Date()): Promise<IssueResult> {
  const paidMembers = await db
    .select({ id: teamMembers.id, name: teamMembers.fullName, userId: teamMembers.userId, teamId: teams.id, stage: teams.stageStatus })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(eq(teams.paymentStatus, "PAID"));
  const checkedIn = new Set(
    (
      await db
        .select({ id: entitlements.teamMemberId })
        .from(entitlements)
        .where(and(eq(entitlements.entitlementType, "GATE_CHECKIN"), isNotNull(entitlements.redeemedAt)))
    ).map((r) => r.id),
  );
  const awardRows = await db.select({ teamId: awards.teamId, title: awards.title }).from(awards);
  const staff = await db.select({ id: user.id, name: user.name, role: user.role }).from(user).where(inArray(user.role, ["JUDGE", "MENTOR"]));

  const rows: NewCert[] = [];
  const add = (r: Omit<NewCert, "certCode" | "issuedAt">) => rows.push({ ...r, certCode: newCertCode(), issuedAt: now });
  for (const m of paidMembers) {
    const base = { userId: m.userId, teamId: m.teamId, teamMemberId: m.id, recipientName: m.name };
    if (opts.participation === "all-paid" || checkedIn.has(m.id)) add({ ...base, category: "PARTICIPATION" });
    if (m.stage === "FINALIST" || m.stage === "WINNER") add({ ...base, category: "FINALIST" });
    for (const a of awardRows.filter((x) => x.teamId === m.teamId)) add({ ...base, category: "WINNER", awardTitle: a.title });
  }
  for (const s of staff) add({ userId: s.id, recipientName: s.name, category: s.role === "JUDGE" ? "JUDGE" : "MENTOR" });

  const byCategory: Record<CertificateCategory, number> = { PARTICIPATION: 0, FINALIST: 0, WINNER: 0, MENTOR: 0, JUDGE: 0 };
  const created: { id: string; category: CertificateCategory }[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const batch = await db.insert(certificates).values(rows.slice(i, i + 200)).onConflictDoNothing().returning({ id: certificates.id, category: certificates.category });
    created.push(...batch);
  }
  for (const c of created) byCategory[c.category]++;

  if (opts.notify && created.length) {
    const q = getQueue(QUEUES.email);
    const { sendEmailJob } = await import("@/lib/notifications");
    for (const c of created) {
      const job = { kind: "certificate" as const, certificateId: c.id };
      try {
        if (q) await q.add(job.kind, job, { jobId: `certificate-${c.id}` });
        else await sendEmailJob(job);
      } catch (e) {
        console.error("[certificates] email not queued:", (e as Error).message);
      }
    }
  }
  return { created: created.length, byCategory };
}

export async function certificateCounts(): Promise<Record<CertificateCategory, number>> {
  const rows = await db.select({ category: certificates.category }).from(certificates).where(isNull(certificates.revokedAt));
  const out: Record<CertificateCategory, number> = { PARTICIPATION: 0, FINALIST: 0, WINNER: 0, MENTOR: 0, JUDGE: 0 };
  for (const r of rows) out[r.category]++;
  return out;
}

export type CertificateView = {
  id: string;
  certCode: string;
  recipientName: string;
  category: CertificateCategory;
  awardTitle: string | null;
  teamName: string | null;
  teamCode: string | null;
  issuedAt: Date;
  revokedAt: Date | null;
};

const viewColumns = {
  id: certificates.id,
  certCode: certificates.certCode,
  recipientName: certificates.recipientName,
  category: certificates.category,
  awardTitle: certificates.awardTitle,
  teamName: teams.name,
  teamCode: teams.teamCode,
  issuedAt: certificates.issuedAt,
  revokedAt: certificates.revokedAt,
};

export async function getCertificateByCode(code: string): Promise<CertificateView | null> {
  const normalised = code.trim().toUpperCase();
  if (!CERT_CODE_PATTERN.test(normalised)) return null;
  const [row] = await db.select(viewColumns).from(certificates).leftJoin(teams, eq(teams.id, certificates.teamId)).where(eq(certificates.certCode, normalised));
  return row ?? null;
}

/** A signed-in person's certificates: as a team member, or as a judge or mentor. */
export async function certificatesForUser(userId: string): Promise<CertificateView[]> {
  const memberIds = (await db.select({ id: teamMembers.id }).from(teamMembers).where(eq(teamMembers.userId, userId))).map((m) => m.id);
  const mine = memberIds.length ? or(inArray(certificates.teamMemberId, memberIds), eq(certificates.userId, userId)) : eq(certificates.userId, userId);
  const rows = await db
    .select(viewColumns)
    .from(certificates)
    .leftJoin(teams, eq(teams.id, certificates.teamId))
    .where(and(mine, isNull(certificates.revokedAt)));
  const order: CertificateCategory[] = ["WINNER", "FINALIST", "PARTICIPATION", "JUDGE", "MENTOR"];
  return rows.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

/** Who a certificate's email goes to: the member's registered email, or the staff account's. */
export async function certificateRecipient(certificateId: string) {
  const [row] = await db
    .select({ cert: certificates, memberEmail: teamMembers.email, userEmail: user.email })
    .from(certificates)
    .leftJoin(teamMembers, eq(teamMembers.id, certificates.teamMemberId))
    .leftJoin(user, eq(user.id, certificates.userId))
    .where(eq(certificates.id, certificateId));
  if (!row) return null;
  return { cert: row.cert, email: row.memberEmail ?? row.userEmail ?? null };
}

/** LinkedIn's "add to profile" link for a certificate. */
export function linkedInAddUrl(c: Pick<CertificateView, "certCode" | "category" | "awardTitle" | "issuedAt">, appUrl: string): string {
  const name = c.category === "WINNER" && c.awardTitle ? `YRC Hackathon 2027 · ${c.awardTitle}` : `YRC Hackathon 2027 · ${CATEGORY_LABEL[c.category]}`;
  const p = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name,
    organizationName: "Youth Red Cross, Easwari Engineering College",
    issueYear: String(c.issuedAt.getUTCFullYear()),
    issueMonth: String(c.issuedAt.getUTCMonth() + 1),
    certUrl: `${appUrl}/verify/${c.certCode}`,
    certId: c.certCode,
  });
  return `https://www.linkedin.com/profile/add?${p.toString()}`;
}
