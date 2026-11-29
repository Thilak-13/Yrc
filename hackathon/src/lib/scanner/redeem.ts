import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { entitlements, teamMembers, teams, user } from "@/db/schema";
import { verifyPassToken } from "@/lib/pass/token";
import { SCAN_MODES, SCAN_MODE_LABELS, type ScanCounts, type ScanMode, type ScannedPerson, type ScanResult } from "./contract";

const SHORT_CODE = /^(YRC27-\d{3,})-([0-9A-F]{8})$/i;

/**
 * Accepts either the signed QR token, or the short code printed under the QR on the pass
 * (e.g. YRC27-001-4071A2FB) that volunteers type when the camera can't read the screen.
 * The short code must match exactly one member of that team; otherwise it's rejected.
 */
export async function resolvePassInput(input: string): Promise<string | null> {
  const text = (input ?? "").trim();
  const fromToken = verifyPassToken(text);
  if (fromToken) return fromToken;

  const m = SHORT_CODE.exec(text);
  if (!m) return null;
  const rows = await db
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(and(eq(teams.teamCode, m[1].toUpperCase()), sql`replace(${teamMembers.id}::text, '-', '') like ${m[2].toLowerCase() + "%"}`))
    .limit(2);
  return rows.length === 1 ? rows[0].id : null;
}

/**
 * Redeems one entitlement (`mode`) for the holder of a scanned pass, at most once.
 *
 * The at-most-once guarantee comes from a single conditional UPDATE
 * (`… WHERE redeemed_at IS NULL RETURNING …`): under concurrent scans of the same pass,
 * PostgreSQL lets exactly one UPDATE match the row; every other one sees it already
 * redeemed and reports ALREADY_REDEEMED.
 */
export async function redeemPass(input: { token: string; mode: ScanMode; volunteerUserId: string }): Promise<ScanResult> {
  const { token, mode, volunteerUserId } = input;

  const memberId = await resolvePassInput(token);
  if (!memberId) return { ok: false, status: "INVALID_PASS", mode };

  const [row] = await db
    .select({
      memberId: teamMembers.id,
      fullName: teamMembers.fullName,
      institution: teamMembers.institution,
      dietaryPref: teamMembers.dietaryPref,
      tshirtSize: teamMembers.tshirtSize,
      teamId: teams.id,
      teamCode: teams.teamCode,
      teamName: teams.name,
      paymentStatus: teams.paymentStatus,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(eq(teamMembers.id, memberId));
  if (!row) return { ok: false, status: "INVALID_PASS", mode };

  const person: ScannedPerson = {
    fullName: row.fullName,
    teamCode: row.teamCode,
    teamName: row.teamName,
    institution: row.institution,
    dietaryPref: row.dietaryPref,
    tshirtSize: row.tshirtSize,
  };

  if (row.paymentStatus !== "PAID") return { ok: false, status: "UNPAID", mode, person };

  if (mode !== "GATE_CHECKIN") {
    const [gate] = await db
      .select({ redeemedAt: entitlements.redeemedAt })
      .from(entitlements)
      .where(and(eq(entitlements.teamMemberId, row.memberId), eq(entitlements.entitlementType, "GATE_CHECKIN")));
    if (!gate?.redeemedAt) {
      return { ok: false, status: "NOT_ENTITLED", mode, person, message: "Check in at the gate first." };
    }
  }

  const redeemed = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(entitlements)
      .set({ redeemedAt: sql`now()`, redeemedByVolunteerId: volunteerUserId })
      .where(
        and(
          eq(entitlements.teamMemberId, row.memberId),
          eq(entitlements.entitlementType, mode),
          isNull(entitlements.redeemedAt),
        ),
      )
      .returning({ redeemedAt: entitlements.redeemedAt });
    if (!updated) return null;

    if (mode === "GATE_CHECKIN") {
      // First check-in of anyone on the team marks the team as arrived. Later stages are never downgraded.
      await tx
        .update(teams)
        .set({ stageStatus: "CHECKED_IN" })
        .where(and(eq(teams.id, row.teamId), eq(teams.stageStatus, "REGISTERED")));
    }
    return updated.redeemedAt!;
  });

  if (redeemed) {
    return { ok: true, status: "REDEEMED", mode, person, redeemedAt: redeemed.toISOString() };
  }

  const [existing] = await db
    .select({ redeemedAt: entitlements.redeemedAt, redeemedByName: user.name })
    .from(entitlements)
    .leftJoin(user, eq(user.id, entitlements.redeemedByVolunteerId))
    .where(and(eq(entitlements.teamMemberId, row.memberId), eq(entitlements.entitlementType, mode)));

  if (existing?.redeemedAt) {
    return {
      ok: false,
      status: "ALREADY_REDEEMED",
      mode,
      person,
      redeemedAt: existing.redeemedAt.toISOString(),
      redeemedByName: existing.redeemedByName ?? null,
    };
  }

  return {
    ok: false,
    status: "NOT_ENTITLED",
    mode,
    person,
    message:
      mode === "GATE_CHECKIN"
        ? "No entry pass on record — send them to the help desk."
        : `Didn't buy ${SCAN_MODE_LABELS[mode]}.`,
  };
}

/** Redeemed vs. issued entitlements, for every scan mode (zeros included). */
export async function getScanCounts(): Promise<ScanCounts[]> {
  const rows = await db
    .select({
      type: entitlements.entitlementType,
      total: sql<number>`count(*)::int`,
      redeemed: sql<number>`count(${entitlements.redeemedAt})::int`,
    })
    .from(entitlements)
    .groupBy(entitlements.entitlementType);
  const byType = new Map(rows.map((r) => [r.type, r]));
  return SCAN_MODES.map((mode) => ({
    mode,
    redeemed: byType.get(mode)?.redeemed ?? 0,
    total: byType.get(mode)?.total ?? 0,
  }));
}
