import { Suspense } from "react";
import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { CalendarClock, Download, Pencil, QrCode, UserPlus, Users } from "lucide-react";
import { db } from "@/db";
import { awards, orders, problemStatements, rounds, tracks } from "@/db/schema";
import { JourneyEndCard, JourneyTracker, NextUpCard, type JourneyEnd } from "@/components/dashboard/journey";
import { PageSkeleton } from "@/components/page-skeleton";
import { InviteShare } from "@/components/team/invite-share";
import { JoinForm } from "@/components/team/join-form";
import { MyDetailsForm } from "@/components/team/my-details-form";
import type { PersonFields } from "@/components/team/fields";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatINR } from "@/lib/billing/pricing";
import { formatEventDates, formatISTDate } from "@/lib/event-format";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { getUserAndTeam } from "@/lib/session-user";
import { getTeamRounds } from "@/lib/submissions/submissions";
import { certificatesForUser } from "@/lib/results/certificates";
import { CertificatesCard } from "@/components/results/certificates-card";
import { buildJourney, nextStep } from "@/lib/teams/journey";
import { cn } from "@/lib/utils";

const PAYMENT_BADGE = {
  UNPAID: { label: "Payment pending", className: "bg-amber-100 text-amber-900 ring-1 ring-amber-200" },
  PARTIAL: { label: "Partly paid", className: "bg-amber-100 text-amber-900 ring-1 ring-amber-200" },
  PAID: { label: "Paid · registration confirmed", className: "bg-emerald-100 text-emerald-900 ring-1 ring-emerald-200" },
} as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

/** Request-time loader (not a component), so reading the clock here is fine. */
async function loadDashboard() {
  const { user, team } = await getUserAndTeam();
  const settings = await getEventSettings();
  const trackId =
    team?.trackId ?? (await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.isActive, true)).orderBy(asc(tracks.createdAt)).limit(1))[0]?.id;
  const [roundOne] = trackId
    ? await db.select({ closesAt: rounds.closesAt }).from(rounds).where(and(eq(rounds.trackId, trackId), eq(rounds.orderIndex, 1)))
    : [];
  const [problem] = team?.problemStatementId
    ? await db.select({ code: problemStatements.code, title: problemStatements.title }).from(problemStatements).where(eq(problemStatements.id, team.problemStatementId))
    : [];
  const [latestOrder] = team ? await db.select().from(orders).where(eq(orders.teamId, team.id)).orderBy(desc(orders.createdAt)).limit(1) : [];
  const now = Date.now();
  const teamRounds = team ? await getTeamRounds(team, new Date(now)) : [];
  const certs = await certificatesForUser(user.id);
  const teamAwards = team && settings.resultsPublishedAt ? (await db.select({ title: awards.title }).from(awards).where(eq(awards.teamId, team.id))).map((a) => a.title) : [];
  return { user, team, settings, roundOneClosesAt: roundOne?.closesAt ?? null, problem: problem ?? null, latestOrder, teamRounds, certs, teamAwards, now };
}

async function DashboardContent(props: PageProps<"/dashboard">) {
  const { error, paid } = await props.searchParams;
  const { user, team, settings, roundOneClosesAt, problem, latestOrder, teamRounds, certs, teamAwards, now } = await loadDashboard();
  const regState = registrationState(settings);
  const eventDates = formatEventDates(settings.startsAt, settings.endsAt);
  const isLeader = team?.leaderId === user.id;
  const lead = team?.members.find((m) => m.isLeader);
  const me = team?.members.find((m) => m.userId === user.id);

  const steps = buildJourney({
    registration: regState,
    registrationOpensAt: settings.registrationOpensAt,
    registrationClosesAt: settings.registrationClosesAt,
    eventStartsAt: settings.startsAt,
    eventDates,
    roundOneClosesAt,
    now: new Date(now),
    rounds: teamRounds,
    eliminated: team?.stageStatus === "ELIMINATED",
    team: team
      ? {
          code: team.teamCode,
          trackName: team.track.name,
          paid: team.paymentStatus === "PAID",
          isLeader,
          leadName: lead?.fullName ?? "your team lead",
          problem,
          abstractLockedAt: team.abstractLockedAt,
        }
      : null,
  });
  const next = nextStep(steps);
  // Once nothing is left to do, the top card tells the ending instead of "All set".
  const end: JourneyEnd | null =
    next || !team
      ? null
      : teamAwards.length
        ? { kind: "winner", teamName: team.name, awards: teamAwards, hasCertificates: certs.length > 0 }
        : team.stageStatus === "ELIMINATED"
          ? { kind: "out", teamName: team.name, resultsOut: Boolean(settings.resultsPublishedAt) }
          : settings.resultsPublishedAt
            ? { kind: "wrap", hasCertificates: certs.length > 0 }
            : null;
  const paidOrder = latestOrder?.status === "PAID" ? latestOrder : null;

  return (
    <div className="grid gap-6">
      {error === "unauthorized" && (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">You don&apos;t have access to that area.</p>
      )}
      {paid && team?.paymentStatus === "PAID" && (
        <p className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900" data-testid="paid-banner">
          Payment received. Your team is registered for YRC Hackathon 2027 — everyone on the team has been emailed. See you on {eventDates}!
        </p>
      )}

      {!team && regState !== "OPEN" ? (
        <section className="card-premium hairline-top flex items-start gap-4 p-6" data-testid="registration-closed">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-yrc-gold/25 text-yrc-maroon">
            <CalendarClock className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-yrc-ink">
              {regState === "CLOSED" ? "Registration has closed" : `Registration opens ${formatISTDate(settings.registrationOpensAt)}`}
            </h2>
            <p className="text-sm text-muted-foreground">
              {regState === "CLOSED"
                ? "Thanks for your interest in YRC Hackathon 2027."
                : "You're signed in, so you can create or join a team the moment it opens."}
            </p>
          </div>
        </section>
      ) : (
        end ? <JourneyEndCard end={end} /> : <NextUpCard step={next} now={now} allDoneText={`See you on ${eventDates} at ${settings.venue}. Bring your college ID and your QR pass.`} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <CertificatesCard certs={certs} />
          {team ? (
            <section className="card-premium hairline-top overflow-hidden p-5 sm:p-6" data-testid="team-card">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-mono text-xs font-bold tracking-widest text-yrc-crimson" data-testid="team-code">
                    {team.teamCode}
                  </p>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-yrc-ink" data-testid="team-name">
                    {team.name}
                  </h2>
                  <p className="text-sm text-muted-foreground">{team.track.name}</p>
                </div>
                <Badge className={cn("h-7 shrink-0 rounded-full px-3 text-xs font-bold", PAYMENT_BADGE[team.paymentStatus].className)} data-testid="payment-status">
                  {PAYMENT_BADGE[team.paymentStatus].label}
                </Badge>
              </div>

              <ul className="mt-5 grid gap-2" data-testid="member-list">
                {team.members.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-secondary/50 px-3 py-2.5">
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold",
                        m.isLeader ? "bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white" : "bg-white text-yrc-maroon ring-1 ring-black/10",
                      )}
                      aria-hidden
                    >
                      {initials(m.fullName)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-semibold text-yrc-ink">
                        <span className="truncate">{m.fullName}</span>
                        {m.isLeader && <span className="rounded-full bg-yrc-gold/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-yrc-maroon">Lead</span>}
                        {m.userId === user.id && <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">You</span>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {m.email} · {m.institution}
                      </span>
                    </span>
                    <span className={cn("shrink-0 text-[11px] font-semibold", m.userId ? "text-emerald-700" : "text-muted-foreground")}>
                      {m.userId ? "Signed in" : "Invited"}
                    </span>
                  </li>
                ))}
              </ul>

              {team.paymentStatus === "UNPAID" && (
                <div className="mt-5">
                  <InviteShare code={team.inviteCode} teamName={team.name} />
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                {isLeader && team.paymentStatus === "UNPAID" && (
                  <>
                    <Link href="/dashboard/checkout" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-xl px-5 font-bold")}>
                      Choose add-ons &amp; pay
                    </Link>
                    <Link href="/dashboard/team/edit" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 gap-1.5 rounded-xl")}>
                      <Pencil className="size-4" aria-hidden /> Edit team
                    </Link>
                  </>
                )}
                {!isLeader && team.paymentStatus === "UNPAID" && (
                  <p className="text-sm text-muted-foreground">Your team lead completes payment for the whole team.</p>
                )}
                {team.paymentStatus === "PAID" && (
                  <Link href="/dashboard/pass" className={cn(buttonVariants({ size: "lg" }), "h-11 gap-1.5 rounded-xl px-5 font-bold")} data-testid="pass-link">
                    <QrCode className="size-4" aria-hidden /> Open my QR pass
                  </Link>
                )}
                {paidOrder && (
                  <a href={`/api/invoices/${paidOrder.id}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 gap-1.5 rounded-xl")} data-testid="receipt-link">
                    <Download className="size-4" aria-hidden /> Receipt ({formatINR(paidOrder.totalPaise)})
                  </a>
                )}
              </div>
            </section>
          ) : (
            regState === "OPEN" && (
              <div className="grid gap-6">
                <section className="card-premium hairline-top flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white">
                    <UserPlus className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-extrabold text-yrc-ink">Register a new team</h2>
                    <p className="mt-1 text-sm text-muted-foreground">You&apos;ll be the team lead: add teammates, then pay once for everyone.</p>
                  </div>
                  <Link href="/dashboard/team/new" className={cn(buttonVariants({ size: "lg" }), "h-11 shrink-0 rounded-xl px-6 font-bold")}>
                    Create a team
                  </Link>
                </section>
                <section className="card-premium p-6">
                  <span className="grid size-11 place-items-center rounded-2xl bg-yrc-gold/30 text-yrc-maroon">
                    <Users className="size-5" aria-hidden />
                  </span>
                  <h2 className="mt-4 text-lg font-extrabold text-yrc-ink">Join an existing team</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Got an invite link? Just open it. If your lead added <span className="font-semibold">{user.email}</span>, you&apos;re already in.
                    Otherwise enter their code:
                  </p>
                  <div className="mt-4">
                    <JoinForm email={user.email} />
                  </div>
                </section>
              </div>
            )
          )}

          {me && (
            <MyDetailsForm
              initial={{
                fullName: me.fullName,
                email: me.email,
                phone: me.phone ?? "",
                institution: me.institution ?? "",
                dietaryPref: me.dietaryPref ?? "VEG",
                tshirtSize: (me.tshirtSize as PersonFields["tshirtSize"]) ?? "M",
                githubUsername: me.githubUsername ?? "",
              }}
            />
          )}
        </div>

        <JourneyTracker steps={steps} />
      </div>
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent {...props} />
    </Suspense>
  );
}
