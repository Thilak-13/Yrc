/**
 * Read-only aggregates for the admin live-ops dashboard and CSV exports.
 *
 * Definitions (keep these in sync with the page copy):
 * - A "participant" is a team_members row on a team whose payment_status is PAID.
 * - "Sold" for an entitlement = entitlement rows issued (they are only created when an order
 *   is paid); "redeemed" = rows with redeemed_at set by a volunteer scan.
 * - Revenue counts PAID orders only.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

const ENTITLEMENT_ORDER = ["GATE_CHECKIN", "BREAKFAST", "LUNCH", "DINNER", "MIDNIGHT_SNACK", "BOARDING", "MERCH"] as const;
export type EntitlementKind = (typeof ENTITLEMENT_ORDER)[number];
export const MEAL_KINDS = ["LUNCH", "DINNER", "MIDNIGHT_SNACK", "BREAKFAST"] as const; // serving order on event day
export type MealKind = (typeof MEAL_KINDS)[number];
export const DIETS = ["VEG", "NON_VEG", "JAIN", "UNSPECIFIED"] as const;
export type Diet = (typeof DIETS)[number];
const TSHIRT_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "UNSPECIFIED"];

export const PAYMENT_STATUSES = ["UNPAID", "PARTIAL", "PAID"] as const;
export const STAGE_STATUSES = [
  "REGISTERED",
  "CHECKED_IN",
  "ROUND_1_PASSED",
  "ROUND_2_PASSED",
  "FINALIST",
  "WINNER",
  "ELIMINATED",
] as const;

const rows = async <T>(q: SQL) => (await db.execute(q)).rows as T[];
const n = (v: unknown) => Number(v ?? 0);

/* ───────────────────────── Overview ───────────────────────── */

export type Overview = {
  teamsTotal: number;
  teamsPaid: number;
  teamsPartial: number;
  teamsUnpaid: number;
  participantsPaid: number;
  membersRegistered: number;
  ordersPaid: number;
  revenueSubtotalPaise: number;
  revenueGstPaise: number;
  revenueTotalPaise: number;
  abstractsLocked: number;
  checkedIn: number;
};

export async function getOverview(): Promise<Overview> {
  const [r] = await rows<Record<string, unknown>>(sql`
    select
      (select count(*) from teams)                                         as teams_total,
      (select count(*) from teams where payment_status = 'PAID')           as teams_paid,
      (select count(*) from teams where payment_status = 'PARTIAL')        as teams_partial,
      (select count(*) from teams where payment_status = 'UNPAID')         as teams_unpaid,
      (select count(*) from team_members m join teams t on t.id = m.team_id
         where t.payment_status = 'PAID')                                  as participants_paid,
      (select count(*) from team_members)                                  as members_registered,
      (select count(*) from orders where status = 'PAID')                  as orders_paid,
      (select coalesce(sum(subtotal_paise), 0) from orders where status = 'PAID') as revenue_subtotal,
      (select coalesce(sum(gst_paise), 0) from orders where status = 'PAID')      as revenue_gst,
      (select coalesce(sum(total_paise), 0) from orders where status = 'PAID')    as revenue_total,
      (select count(*) from teams where abstract_locked_at is not null)    as abstracts_locked,
      (select count(*) from entitlements
         where entitlement_type = 'GATE_CHECKIN' and redeemed_at is not null) as checked_in
  `);
  return {
    teamsTotal: n(r.teams_total),
    teamsPaid: n(r.teams_paid),
    teamsPartial: n(r.teams_partial),
    teamsUnpaid: n(r.teams_unpaid),
    participantsPaid: n(r.participants_paid),
    membersRegistered: n(r.members_registered),
    ordersPaid: n(r.orders_paid),
    revenueSubtotalPaise: n(r.revenue_subtotal),
    revenueGstPaise: n(r.revenue_gst),
    revenueTotalPaise: n(r.revenue_total),
    abstractsLocked: n(r.abstracts_locked),
    checkedIn: n(r.checked_in),
  };
}

/* ───────────────────────── Tracks ───────────────────────── */

export type TrackStat = { slug: string; name: string; teams: number; paidTeams: number; participantsPaid: number; revenueTotalPaise: number };

export async function getTrackStats(): Promise<TrackStat[]> {
  const r = await rows<Record<string, unknown>>(sql`
    select tr.slug, tr.name,
      (select count(*) from teams t where t.track_id = tr.id) as teams,
      (select count(*) from teams t where t.track_id = tr.id and t.payment_status = 'PAID') as paid_teams,
      (select count(*) from team_members m join teams t on t.id = m.team_id
         where t.track_id = tr.id and t.payment_status = 'PAID') as participants_paid,
      (select coalesce(sum(o.total_paise), 0) from orders o join teams t on t.id = o.team_id
         where t.track_id = tr.id and o.status = 'PAID') as revenue_total
    from tracks tr
    order by tr.name
  `);
  return r.map((x) => ({
    slug: String(x.slug),
    name: String(x.name),
    teams: n(x.teams),
    paidTeams: n(x.paid_teams),
    participantsPaid: n(x.participants_paid),
    revenueTotalPaise: n(x.revenue_total),
  }));
}

/* ───────────────────────── Entitlements ───────────────────────── */

export type EntitlementStat = { kind: EntitlementKind; sold: number; redeemed: number };

/** Every entitlement kind, always present (zeros included), in event-day order. */
export async function getEntitlementStats(): Promise<EntitlementStat[]> {
  const r = await rows<{ kind: EntitlementKind; sold: unknown; redeemed: unknown }>(sql`
    select entitlement_type as kind, count(*) as sold, count(redeemed_at) as redeemed
    from entitlements group by entitlement_type
  `);
  const by = new Map(r.map((x) => [x.kind, x]));
  return ENTITLEMENT_ORDER.map((kind) => ({ kind, sold: n(by.get(kind)?.sold), redeemed: n(by.get(kind)?.redeemed) }));
}

/* ───────────────────────── Add-on stock ───────────────────────── */

export type AddonStat = {
  slug: string;
  name: string;
  category: string;
  scope: string;
  pricePaise: number;
  /** Units on PAID orders. */
  sold: number;
  /** Units held by unpaid (CREATED) checkouts right now. */
  reserved: number;
  /** null = unlimited */
  stockRemaining: number | null;
  isActive: boolean;
};

export async function getAddonStats(): Promise<AddonStat[]> {
  const r = await rows<Record<string, unknown>>(sql`
    select a.slug, a.name, a.category, a.scope, a.price_paise, a.stock_remaining, a.is_active,
      coalesce((select sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id
                where oi.addon_id = a.id and o.status = 'PAID'), 0) as sold,
      coalesce((select sum(oi.quantity) from order_items oi join orders o on o.id = oi.order_id
                where oi.addon_id = a.id and o.status = 'CREATED'), 0) as reserved
    from addons a
    order by a.category, a.name
  `);
  return r.map((x) => ({
    slug: String(x.slug),
    name: String(x.name),
    category: String(x.category),
    scope: String(x.scope),
    pricePaise: n(x.price_paise),
    sold: n(x.sold),
    reserved: n(x.reserved),
    stockRemaining: x.stock_remaining === null ? null : n(x.stock_remaining),
    isActive: Boolean(x.is_active),
  }));
}

/* ───────────────────────── Catering ───────────────────────── */

export type DietCounts = Record<Diet, number> & { total: number };
const emptyDiet = (): DietCounts => ({ VEG: 0, NON_VEG: 0, JAIN: 0, UNSPECIFIED: 0, total: 0 });

export type Catering = {
  /** All PAID participants by dietary preference. */
  participants: DietCounts;
  /** Meal passes sold, by meal and dietary preference — what to order from the caterer. */
  meals: ({ meal: MealKind } & DietCounts & { redeemed: number })[];
};

export async function getCatering(): Promise<Catering> {
  const people = await rows<{ diet: Diet; c: unknown }>(sql`
    select coalesce(m.dietary_pref::text, 'UNSPECIFIED') as diet, count(*) as c
    from team_members m join teams t on t.id = m.team_id
    where t.payment_status = 'PAID'
    group by 1
  `);
  const participants = emptyDiet();
  for (const p of people) {
    participants[p.diet] = n(p.c);
    participants.total += n(p.c);
  }

  const meals = await rows<{ meal: MealKind; diet: Diet; c: unknown; redeemed: unknown }>(sql`
    select e.entitlement_type as meal, coalesce(m.dietary_pref::text, 'UNSPECIFIED') as diet,
           count(*) as c, count(e.redeemed_at) as redeemed
    from entitlements e join team_members m on m.id = e.team_member_id
    where e.entitlement_type in ('BREAKFAST', 'LUNCH', 'DINNER', 'MIDNIGHT_SNACK')
    group by 1, 2
  `);
  return {
    participants,
    meals: MEAL_KINDS.map((meal) => {
      const row = { meal, ...emptyDiet(), redeemed: 0 };
      for (const x of meals.filter((m) => m.meal === meal)) {
        row[x.diet] = n(x.c);
        row.total += n(x.c);
        row.redeemed += n(x.redeemed);
      }
      return row;
    }),
  };
}

/* ───────────────────────── T-shirts ───────────────────────── */

export type TshirtStat = { size: string; count: number; collected: number };

/** People holding a MERCH entitlement (the event T-shirt add-on), by size. */
export async function getTshirtSizes(): Promise<TshirtStat[]> {
  const r = await rows<{ size: string; c: unknown; collected: unknown }>(sql`
    select coalesce(nullif(m.tshirt_size, ''), 'UNSPECIFIED') as size, count(*) as c, count(e.redeemed_at) as collected
    from entitlements e join team_members m on m.id = e.team_member_id
    where e.entitlement_type = 'MERCH'
    group by 1
  `);
  const rank = (s: string) => (TSHIRT_ORDER.includes(s) ? TSHIRT_ORDER.indexOf(s) : TSHIRT_ORDER.length);
  return r
    .map((x) => ({ size: x.size, count: n(x.c), collected: n(x.collected) }))
    .sort((a, b) => rank(a.size) - rank(b.size) || a.size.localeCompare(b.size));
}

/* ───────────────────────── Problem statements ───────────────────────── */

export type ProblemStat = {
  code: string;
  title: string;
  trackName: string;
  lockedCount: number;
  maxTeams: number | null;
  /** Teams that have actually chosen this problem (cross-check for lockedCount). */
  teamsChosen: number;
  isActive: boolean;
};

export async function getProblemStats(): Promise<ProblemStat[]> {
  const r = await rows<Record<string, unknown>>(sql`
    select p.code, p.title, tr.name as track_name, p.locked_count, p.max_teams, p.is_active,
      (select count(*) from teams t where t.problem_statement_id = p.id) as teams_chosen
    from problem_statements p join tracks tr on tr.id = p.track_id
    order by p.code
  `);
  return r.map((x) => ({
    code: String(x.code),
    title: String(x.title),
    trackName: String(x.track_name),
    lockedCount: n(x.locked_count),
    maxTeams: x.max_teams === null ? null : n(x.max_teams),
    teamsChosen: n(x.teams_chosen),
    isActive: Boolean(x.is_active),
  }));
}

/* ───────────────────────── Team list ───────────────────────── */

export type TeamListFilters = {
  q?: string;
  payment?: (typeof PAYMENT_STATUSES)[number];
  stage?: (typeof STAGE_STATUSES)[number];
  page?: number;
  pageSize?: number;
};

export type TeamRow = {
  id: string;
  teamCode: string;
  name: string;
  trackName: string;
  leaderName: string | null;
  leaderEmail: string | null;
  leaderPhone: string | null;
  institution: string | null;
  memberCount: number;
  paymentStatus: string;
  stageStatus: string;
  problemCode: string | null;
  abstractLocked: boolean;
  paidTotalPaise: number;
  checkedIn: number;
  createdAt: Date;
};

/** Escapes LIKE wildcards so a search for "50%" means the literal text. */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function teamWhere(f: TeamListFilters): SQL {
  const parts: SQL[] = [sql`true`];
  const q = f.q?.trim();
  if (q) {
    const pat = likePattern(q);
    parts.push(sql`(t.name ilike ${pat} or t.team_code ilike ${pat} or exists (
      select 1 from team_members sm where sm.team_id = t.id and (sm.email ilike ${pat} or sm.full_name ilike ${pat})))`);
  }
  if (f.payment && (PAYMENT_STATUSES as readonly string[]).includes(f.payment)) parts.push(sql`t.payment_status = ${f.payment}`);
  if (f.stage && (STAGE_STATUSES as readonly string[]).includes(f.stage)) parts.push(sql`t.stage_status = ${f.stage}`);
  return sql.join(parts, sql` and `);
}

const TEAM_SELECT = sql`
  select t.id, t.team_code, t.name, tr.name as track_name, t.payment_status, t.stage_status, t.created_at,
    (t.abstract_locked_at is not null) as abstract_locked,
    p.code as problem_code,
    l.full_name as leader_name, l.email as leader_email, l.phone as leader_phone, l.institution,
    (select count(*) from team_members m where m.team_id = t.id) as member_count,
    (select coalesce(sum(o.total_paise), 0) from orders o where o.team_id = t.id and o.status = 'PAID') as paid_total,
    (select count(*) from entitlements e join team_members m on m.id = e.team_member_id
       where m.team_id = t.id and e.entitlement_type = 'GATE_CHECKIN' and e.redeemed_at is not null) as checked_in
  from teams t
  join tracks tr on tr.id = t.track_id
  left join problem_statements p on p.id = t.problem_statement_id
  left join team_members l on l.team_id = t.id and l.is_leader
`;

const toTeamRow = (x: Record<string, unknown>): TeamRow => ({
  id: String(x.id),
  teamCode: String(x.team_code),
  name: String(x.name),
  trackName: String(x.track_name),
  leaderName: (x.leader_name as string) ?? null,
  leaderEmail: (x.leader_email as string) ?? null,
  leaderPhone: (x.leader_phone as string) ?? null,
  institution: (x.institution as string) ?? null,
  memberCount: n(x.member_count),
  paymentStatus: String(x.payment_status),
  stageStatus: String(x.stage_status),
  problemCode: (x.problem_code as string) ?? null,
  abstractLocked: Boolean(x.abstract_locked),
  paidTotalPaise: n(x.paid_total),
  checkedIn: n(x.checked_in),
  createdAt: new Date(x.created_at as string),
});

export async function listTeams(f: TeamListFilters = {}): Promise<{ rows: TeamRow[]; total: number; page: number; pageCount: number; pageSize: number }> {
  const pageSize = Math.min(Math.max(f.pageSize ?? 25, 1), 200);
  const where = teamWhere(f);
  const [{ c }] = await rows<{ c: unknown }>(sql`select count(*) as c from teams t where ${where}`);
  const total = n(c);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(Math.floor(f.page ?? 1), 1), pageCount);
  const r = await rows<Record<string, unknown>>(
    sql`${TEAM_SELECT} where ${where} order by t.team_code limit ${pageSize} offset ${(page - 1) * pageSize}`,
  );
  return { rows: r.map(toTeamRow), total, page, pageCount, pageSize };
}

/* ───────────────────────── Export datasets ───────────────────────── */

export async function exportTeams(): Promise<TeamRow[]> {
  return (await rows<Record<string, unknown>>(sql`${TEAM_SELECT} order by t.team_code`)).map(toTeamRow);
}

export type ParticipantRow = {
  teamCode: string;
  teamName: string;
  trackName: string;
  paymentStatus: string;
  isLeader: boolean;
  fullName: string;
  email: string;
  phone: string | null;
  institution: string | null;
  dietaryPref: string | null;
  tshirtSize: string | null;
  githubUsername: string | null;
  signedIn: boolean;
  checkedIn: boolean;
  entitlements: string;
};

/** Every registered person (paid or not), one row each, ordered by team. */
export async function exportParticipants(): Promise<ParticipantRow[]> {
  const r = await rows<Record<string, unknown>>(sql`
    select t.team_code, t.name as team_name, tr.name as track_name, t.payment_status,
      m.is_leader, m.full_name, m.email, m.phone, m.institution, m.dietary_pref, m.tshirt_size, m.github_username,
      (m.user_id is not null) as signed_in,
      exists (select 1 from entitlements e where e.team_member_id = m.id
              and e.entitlement_type = 'GATE_CHECKIN' and e.redeemed_at is not null) as checked_in,
      coalesce((select string_agg(e.entitlement_type::text, ' ' order by e.entitlement_type)
                from entitlements e where e.team_member_id = m.id), '') as entitlements
    from team_members m
    join teams t on t.id = m.team_id
    join tracks tr on tr.id = t.track_id
    order by t.team_code, m.is_leader desc, m.full_name
  `);
  return r.map((x) => ({
    teamCode: String(x.team_code),
    teamName: String(x.team_name),
    trackName: String(x.track_name),
    paymentStatus: String(x.payment_status),
    isLeader: Boolean(x.is_leader),
    fullName: String(x.full_name),
    email: String(x.email),
    phone: (x.phone as string) ?? null,
    institution: (x.institution as string) ?? null,
    dietaryPref: (x.dietary_pref as string) ?? null,
    tshirtSize: (x.tshirt_size as string) ?? null,
    githubUsername: (x.github_username as string) ?? null,
    signedIn: Boolean(x.signed_in),
    checkedIn: Boolean(x.checked_in),
    entitlements: String(x.entitlements),
  }));
}
