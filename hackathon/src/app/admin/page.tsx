import { Suspense } from "react";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { smtpHealth } from "@/lib/mailer";
import { AdminSkeleton } from "@/components/page-skeleton";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAddonStats,
  getCatering,
  getEntitlementStats,
  getOverview,
  getProblemStats,
  getTrackStats,
  getTshirtSizes,
  listTeams,
  PAYMENT_STATUSES,
  STAGE_STATUSES,
  type TeamListFilters,
} from "@/lib/admin/stats";
import { requireRole } from "@/lib/auth-guard";
import { formatINR } from "@/lib/billing/pricing";
import { ADMIN_ROLES } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin" };

const KIND_LABEL: Record<string, string> = {
  GATE_CHECKIN: "Gate check-in",
  BREAKFAST: "Breakfast (30 Jan)",
  LUNCH: "Lunch (29 Jan)",
  DINNER: "Dinner (29 Jan)",
  MIDNIGHT_SNACK: "Midnight snacks",
  BOARDING: "Rest area",
  MERCH: "T-shirt",
};
const PAYMENT_LABEL: Record<string, string> = { UNPAID: "Unpaid", PARTIAL: "Partly paid", PAID: "Paid" };
const STAGE_LABEL = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ");
const nf = new Intl.NumberFormat("en-IN");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function Stat({ label, value, detail, testId }: { label: string; value: string; detail?: string; testId?: string }) {
  return (
    <Card className="gap-1 py-4 print:break-inside-avoid">
      <CardContent className="px-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums text-yrc-maroon" data-testid={testId}>
          {value}
        </p>
        {detail && <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>}
      </CardContent>
    </Card>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const w = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
      <div className="h-full rounded-full bg-yrc-crimson" style={{ width: `${w}%` }} />
    </div>
  );
}

function Section({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("print:break-inside-avoid print:shadow-none", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="min-w-0">
        <ScrollRegion label={title}>{children}</ScrollRegion>
      </CardContent>
    </Card>
  );
}

const th = "px-3 py-2 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground";
const td = "px-3 py-2 align-middle";
const num = "px-3 py-2 text-right tabular-nums";

async function EmailStatus() {
  const h = await smtpHealth();
  if (h.ok && h.mode === "smtp") {
    return <p className="text-xs font-medium text-emerald-700" data-testid="email-status">✓ Sign-in and receipt emails are working.</p>;
  }
  if (h.ok) {
    return <p className="text-xs text-muted-foreground" data-testid="email-status">Development mode: sign-in codes are printed to the server console.</p>;
  }
  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert" data-testid="email-status">
      <strong>Sign-in emails aren&apos;t working.</strong> Nobody can sign in with an emailed code until this is fixed. {h.detail}
    </div>
  );
}

async function AdminContent(props: PageProps<"/admin">) {
  await requireRole(ADMIN_ROLES); // defence in depth; the layout also gates this route
  const sp = await props.searchParams;
  const filters: TeamListFilters = {
    q: one(sp.q).slice(0, 100),
    payment: (PAYMENT_STATUSES as readonly string[]).includes(one(sp.payment)) ? (one(sp.payment) as TeamListFilters["payment"]) : undefined,
    stage: (STAGE_STATUSES as readonly string[]).includes(one(sp.stage)) ? (one(sp.stage) as TeamListFilters["stage"]) : undefined,
    page: Number(one(sp.page)) || 1,
    pageSize: 25,
  };

  const [overview, tracks, entitlements, addons, catering, tshirts, problems, teams] = await Promise.all([
    getOverview(),
    getTrackStats(),
    getEntitlementStats(),
    getAddonStats(),
    getCatering(),
    getTshirtSizes(),
    getProblemStats(),
    listTeams(filters),
  ]);
  const gate = entitlements.find((e) => e.kind === "GATE_CHECKIN")!;
  const updatedAt = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (filters.q) p.set("q", filters.q);
    if (filters.payment) p.set("payment", filters.payment);
    if (filters.stage) p.set("stage", filters.stage);
    p.set("page", String(page));
    return `/admin?${p.toString()}#teams`;
  };

  return (
    <div className="grid gap-6" data-testid="admin-dashboard">
      <EmailStatus />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Live operations · updated {updatedAt} IST <span className="print:hidden">· reload for the latest numbers</span>
        </p>
        <div className="flex flex-wrap gap-2 print:hidden">
          {(["teams", "participants", "catering"] as const).map((k) => (
            <a key={k} href={`/api/admin/export/${k}`} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid={`export-${k}`}>
              Export {k} (CSV)
            </a>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Teams paid" value={`${nf.format(overview.teamsPaid)} / ${nf.format(overview.teamsTotal)}`} detail={`${overview.teamsUnpaid} unpaid${overview.teamsPartial ? ` · ${overview.teamsPartial} partly paid` : ""}`} testId="stat-teams" />
        <Stat label="Participants" value={nf.format(overview.participantsPaid)} detail={`${nf.format(overview.membersRegistered)} registered incl. unpaid`} testId="stat-participants" />
        <Stat label="Revenue" value={formatINR(overview.revenueTotalPaise)} detail={`${formatINR(overview.revenueSubtotalPaise)} + ${formatINR(overview.revenueGstPaise)} GST`} testId="stat-revenue" />
        <Stat label="Checked in" value={`${nf.format(gate.redeemed)} / ${nf.format(gate.sold)}`} detail={`${pct(gate.redeemed, gate.sold)}% of paid participants`} testId="stat-checkin" />
        <Stat label="Abstracts locked" value={`${nf.format(overview.abstractsLocked)} / ${nf.format(overview.teamsPaid)}`} detail="of paid teams" testId="stat-abstracts" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Registrations by track">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className={th}>Track</th>
                <th className={cn(th, "text-right")}>Teams</th>
                <th className={cn(th, "text-right")}>Paid</th>
                <th className={cn(th, "text-right")}>Participants</th>
                <th className={cn(th, "text-right")}>Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tracks.map((t) => (
                <tr key={t.slug}>
                  <td className={td}>{t.name}</td>
                  <td className={num}>{t.teams}</td>
                  <td className={num}>{t.paidTeams}</td>
                  <td className={num}>{t.participantsPaid}</td>
                  <td className={num}>{formatINR(t.revenueTotalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Event day: passes used" description="Sold = issued with paid orders · Used = scanned by a volunteer">
          <table className="w-full text-sm" data-testid="entitlement-table">
            <thead>
              <tr className="border-b">
                <th className={th}>Pass</th>
                <th className={cn(th, "text-right")}>Used</th>
                <th className={cn(th, "text-right")}>Sold</th>
                <th className={cn(th, "w-28")}>Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entitlements.map((e) => (
                <tr key={e.kind}>
                  <td className={td}>{KIND_LABEL[e.kind]}</td>
                  <td className={num}>{e.redeemed}</td>
                  <td className={num}>{e.sold}</td>
                  <td className={td}>
                    <Bar value={e.redeemed} max={e.sold} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Section title="Catering" description="Meal passes sold by food preference — order from the caterer using these counts.">
          <table className="w-full text-sm" data-testid="catering-table">
            <thead>
              <tr className="border-b">
                <th className={th}>Meal</th>
                <th className={cn(th, "text-right")}>Veg</th>
                <th className={cn(th, "text-right")}>Non-veg</th>
                <th className={cn(th, "text-right")}>Jain</th>
                <th className={cn(th, "text-right")}>Not set</th>
                <th className={cn(th, "text-right")}>Total</th>
                <th className={cn(th, "text-right")}>Served</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {catering.meals.map((m) => (
                <tr key={m.meal}>
                  <td className={td}>{KIND_LABEL[m.meal]}</td>
                  <td className={num}>{m.VEG}</td>
                  <td className={num}>{m.NON_VEG}</td>
                  <td className={num}>{m.JAIN}</td>
                  <td className={num}>{m.UNSPECIFIED}</td>
                  <td className={cn(num, "font-bold")}>{m.total}</td>
                  <td className={num}>{m.redeemed}</td>
                </tr>
              ))}
              <tr className="bg-muted/50 font-semibold">
                <td className={td}>All paid participants</td>
                <td className={num}>{catering.participants.VEG}</td>
                <td className={num}>{catering.participants.NON_VEG}</td>
                <td className={num}>{catering.participants.JAIN}</td>
                <td className={num}>{catering.participants.UNSPECIFIED}</td>
                <td className={num}>{catering.participants.total}</td>
                <td className={num}>—</td>
              </tr>
            </tbody>
          </table>
        </Section>

        <Section title="T-shirt sizes" description="People who bought the event T-shirt.">
          {tshirts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No T-shirts sold yet.</p>
          ) : (
            <table className="w-full text-sm" data-testid="tshirt-table">
              <thead>
                <tr className="border-b">
                  <th className={th}>Size</th>
                  <th className={cn(th, "text-right")}>Sold</th>
                  <th className={cn(th, "text-right")}>Handed out</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tshirts.map((t) => (
                  <tr key={t.size}>
                    <td className={td}>{t.size === "UNSPECIFIED" ? "Not set" : t.size}</td>
                    <td className={num}>{t.count}</td>
                    <td className={num}>{t.collected}</td>
                  </tr>
                ))}
                <tr className="bg-muted/50 font-semibold">
                  <td className={td}>Total</td>
                  <td className={num}>{tshirts.reduce((s, t) => s + t.count, 0)}</td>
                  <td className={num}>{tshirts.reduce((s, t) => s + t.collected, 0)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Add-ons & stock" description="Reserved = held by checkouts that haven't been paid yet.">
          <table className="w-full text-sm" data-testid="addon-table">
            <thead>
              <tr className="border-b">
                <th className={th}>Add-on</th>
                <th className={cn(th, "text-right")}>Price</th>
                <th className={cn(th, "text-right")}>Sold</th>
                <th className={cn(th, "text-right")}>Reserved</th>
                <th className={cn(th, "text-right")}>Left</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {addons.map((a) => (
                <tr key={a.slug} className={cn(!a.isActive && "text-muted-foreground")}>
                  <td className={td}>
                    {a.name}
                    {!a.isActive && <span className="ml-1 text-xs">(inactive)</span>}
                  </td>
                  <td className={num}>{formatINR(a.pricePaise)}</td>
                  <td className={num}>{a.sold}</td>
                  <td className={num}>{a.reserved}</td>
                  <td className={cn(num, a.stockRemaining !== null && a.stockRemaining <= 5 && "font-bold text-destructive")}>
                    {a.stockRemaining === null ? "∞" : a.stockRemaining}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Problem statements" description="Teams locked in against each statement's cap.">
          <table className="w-full text-sm" data-testid="problem-table">
            <thead>
              <tr className="border-b">
                <th className={th}>Code</th>
                <th className={th}>Title</th>
                <th className={cn(th, "text-right")}>Locked</th>
                <th className={cn(th, "w-24")}>Fill</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {problems.map((p) => (
                <tr key={p.code} className={cn(!p.isActive && "text-muted-foreground")}>
                  <td className={cn(td, "whitespace-nowrap font-mono text-xs font-bold")}>{p.code}</td>
                  <td className={td}>
                    {p.title}
                    <span className="block text-xs text-muted-foreground">{p.trackName}</span>
                  </td>
                  <td className={num}>
                    {p.lockedCount} / {p.maxTeams ?? "∞"}
                  </td>
                  <td className={td}>{p.maxTeams ? <Bar value={p.lockedCount} max={p.maxTeams} /> : <span className="text-xs text-muted-foreground">No cap</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>

      <Section title={`Teams (${nf.format(teams.total)})`} className="scroll-mt-24" description="Search by team name, code, or a member's name or email.">
        <form method="get" action="/admin#teams" id="teams" className="mb-4 flex flex-wrap items-end gap-3 print:hidden" role="search">
          <label className="grid gap-1 text-xs font-semibold">
            Search
            <input
              name="q"
              defaultValue={filters.q}
              placeholder="Team, code or email"
              className="h-9 w-56 rounded-lg border border-input bg-background px-3 text-sm font-normal"
              data-testid="team-search"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold">
            Payment
            <select name="payment" defaultValue={filters.payment ?? ""} className="h-9 rounded-lg border border-input bg-background px-2 text-sm font-normal" data-testid="filter-payment">
              <option value="">All</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PAYMENT_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold">
            Stage
            <select name="stage" defaultValue={filters.stage ?? ""} className="h-9 rounded-lg border border-input bg-background px-2 text-sm font-normal">
              <option value="">All</option>
              {STAGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABEL(s)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonVariants({ size: "sm" })} data-testid="team-search-submit">
            Apply
          </button>
          {(filters.q || filters.payment || filters.stage) && (
            <Link href="/admin#teams" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Clear
            </Link>
          )}
        </form>

        {teams.rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-teams">
            No teams match.
          </p>
        ) : (
          <table className="w-full text-sm" data-testid="team-table">
            <thead>
              <tr className="border-b">
                <th className={th}>Team</th>
                <th className={th}>Lead</th>
                <th className={th}>Track</th>
                <th className={cn(th, "text-right")}>Members</th>
                <th className={th}>Payment</th>
                <th className={th}>Stage</th>
                <th className={cn(th, "text-right")}>Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {teams.rows.map((t) => (
                <tr key={t.id} data-testid="team-row">
                  <td className={td}>
                    <span className="font-mono text-xs font-bold text-yrc-crimson">{t.teamCode}</span>
                    <span className="block font-semibold">{t.name}</span>
                    {t.problemCode && (
                      <span className="text-xs text-muted-foreground">
                        {t.problemCode}
                        {t.abstractLocked && " · abstract locked"}
                      </span>
                    )}
                  </td>
                  <td className={td}>
                    {t.leaderName}
                    <span className="block text-xs text-muted-foreground">{t.leaderEmail}</span>
                    {t.leaderPhone && <span className="block text-xs text-muted-foreground">{t.leaderPhone}</span>}
                  </td>
                  <td className={td}>{t.trackName}</td>
                  <td className={num}>
                    {t.memberCount}
                    {t.checkedIn > 0 && <span className="block text-xs text-emerald-700">{t.checkedIn} in</span>}
                  </td>
                  <td className={td}>
                    <Badge
                      className={cn(
                        "font-bold",
                        t.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900",
                      )}
                    >
                      {PAYMENT_LABEL[t.paymentStatus] ?? t.paymentStatus}
                    </Badge>
                  </td>
                  <td className={td}>{STAGE_LABEL(t.stageStatus)}</td>
                  <td className={num}>{t.paidTotalPaise ? formatINR(t.paidTotalPaise) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {teams.pageCount > 1 && (
          <nav className="mt-4 flex items-center justify-between text-sm print:hidden" aria-label="Team list pages">
            {teams.page > 1 ? (
              <Link href={pageHref(teams.page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground" data-testid="team-page">
              Page {teams.page} of {teams.pageCount}
            </span>
            {teams.page < teams.pageCount ? (
              <Link href={pageHref(teams.page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Next →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </Section>
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminContent {...props} />
    </Suspense>
  );
}
