import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JoinForm } from "@/components/team/join-form";
import { formatINR } from "@/lib/billing/pricing";
import { formatISTDate } from "@/lib/event-format";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { getUserAndTeam } from "@/lib/session-user";
import { cn } from "@/lib/utils";

const PAYMENT_BADGE = {
  UNPAID: { label: "Payment pending", className: "bg-amber-100 text-amber-900" },
  PARTIAL: { label: "Partly paid", className: "bg-amber-100 text-amber-900" },
  PAID: { label: "Paid · registration confirmed", className: "bg-emerald-100 text-emerald-900" },
} as const;

async function DashboardContent(props: PageProps<"/dashboard">) {
  const { error, paid } = await props.searchParams;
  const { user, team } = await getUserAndTeam();
  const settings = await getEventSettings();
  const regState = registrationState(settings);

  const banner =
    error === "unauthorized" ? (
      <p className="mb-6 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        You don&apos;t have access to that area.
      </p>
    ) : null;

  if (!team) {
    return (
      <>
        {banner}
        {regState !== "OPEN" ? (
          <Card>
            <CardHeader>
              <CardTitle>{regState === "CLOSED" ? "Registration has closed" : `Registration opens ${formatISTDate(settings.registrationOpensAt)}`}</CardTitle>
              <CardDescription>
                {regState === "CLOSED"
                  ? "Thanks for your interest in YRC Hackathon 2027."
                  : "Come back then to register your team. You're signed in, so you'll go straight to registration."}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Register a new team</CardTitle>
                <CardDescription>You&apos;ll be the team lead: add your teammates and pay for the team.</CardDescription>
              </CardHeader>
              <CardContent>
                <Link href="/dashboard/team/new" className={cn(buttonVariants({ size: "lg" }), "h-11 w-full font-bold")}>
                  Create a team
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Join an existing team</CardTitle>
                <CardDescription>
                  If your lead added <span className="font-semibold">{user.email}</span>, you&apos;re already in. Otherwise enter their invite code.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <JoinForm email={user.email} />
              </CardContent>
            </Card>
          </div>
        )}
      </>
    );
  }

  const isLeader = team.leaderId === user.id;
  const pay = PAYMENT_BADGE[team.paymentStatus];
  const [latestOrder] = await db.select().from(orders).where(eq(orders.teamId, team.id)).orderBy(desc(orders.createdAt)).limit(1);
  const paidOrder = latestOrder?.status === "PAID" ? latestOrder : null;

  return (
    <div className="grid gap-6">
      {banner}
      {paid && team.paymentStatus === "PAID" && (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900" data-testid="paid-banner">
          Payment received. Your team is registered for YRC Hackathon 2027 — see you on 29 January!
        </p>
      )}
      <Card className="overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-yrc-crimson via-yrc-maroon to-yrc-gold" />
        <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid gap-1.5">
            <CardDescription className="font-mono text-xs font-bold tracking-widest text-yrc-crimson" data-testid="team-code">
              {team.teamCode}
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold" data-testid="team-name">
              {team.name}
            </CardTitle>
            <CardDescription>{team.track.name}</CardDescription>
          </div>
          <Badge className={cn("h-7 px-3 text-xs font-bold", pay.className)} data-testid="payment-status">
            {pay.label}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-6">
          <ul className="divide-y rounded-xl border" data-testid="member-list">
            {team.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold">{m.fullName}</span>
                  {m.isLeader && <span className="ml-2 text-xs font-bold text-yrc-crimson">LEAD</span>}
                  <span className="block text-xs text-muted-foreground">
                    {m.email} · {m.institution}
                  </span>
                </span>
                <span className={cn("text-xs font-semibold", m.userId ? "text-emerald-700" : "text-muted-foreground")}>
                  {m.userId ? "Signed in" : "Not signed in yet"}
                </span>
              </li>
            ))}
          </ul>

          {team.paymentStatus === "UNPAID" && (
            <div className="rounded-xl bg-muted px-4 py-3 text-sm">
              Invite code: <span className="font-mono text-base font-bold tracking-[0.25em]" data-testid="invite-code">{team.inviteCode}</span>
              <span className="block text-xs text-muted-foreground">Teammates you didn&apos;t list can join with this code until the team pays.</span>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {isLeader && team.paymentStatus === "UNPAID" && (
              <>
                <Link href="/dashboard/checkout" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6 font-bold")}>
                  Choose add-ons &amp; pay
                </Link>
                <Link href="/dashboard/team/edit" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}>
                  Edit team
                </Link>
              </>
            )}
            {!isLeader && team.paymentStatus === "UNPAID" && (
              <p className="text-sm text-muted-foreground">Your team lead completes payment for the whole team.</p>
            )}
            {team.paymentStatus === "PAID" && (
              <Link href="/dashboard/pass" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6 font-bold")} data-testid="pass-link">
                Open my QR pass
              </Link>
            )}
            {paidOrder && (
              <a href={`/api/invoices/${paidOrder.id}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")} data-testid="receipt-link">
                Download receipt ({formatINR(paidOrder.totalPaise)})
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      {team.paymentStatus === "PAID" && (
        <Card>
          <CardHeader>
            <CardTitle>Next steps before 29 January</CardTitle>
            <CardDescription>Complete these before Round 1 closes.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 sm:grid-cols-3">
              {[
                { href: "/dashboard/problems", title: "1. Choose a problem statement", done: !!team.problemStatementId, doneText: "Chosen" },
                { href: "/dashboard/abstract", title: "2. Submit your idea abstract", done: !!team.abstractLockedAt, doneText: "Submitted" },
                { href: "/dashboard/pass", title: "3. Save your QR pass", done: false, doneText: "" },
              ].map((s) => (
                <li key={s.href}>
                  <Link href={s.href} className="block h-full rounded-xl border p-4 text-sm transition hover:border-yrc-maroon hover:bg-accent" data-testid="next-step">
                    <span className="font-bold">{s.title}</span>
                    <span className={cn("mt-1 block text-xs font-semibold", s.done ? "text-emerald-700" : "text-muted-foreground")}>
                      {s.done ? `✓ ${s.doneText}` : "Open →"}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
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
