import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getRoundOne, getTeamProblem, listProblemStatements, problemFilterOptions } from "@/lib/problems/queries";
import { getUserAndTeam } from "@/lib/session-user";
import { cn } from "@/lib/utils";
import { ProblemFilters, ProblemList } from "./problem-catalog";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Problem statements" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

const IST = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";

async function ProblemsContent(props: PageProps<"/dashboard/problems">) {
  const sp = await props.searchParams;
  const { user, team } = await getUserAndTeam();

  if (!team) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Register a team first</CardTitle>
          <CardDescription>Problem statements are revealed to registered teams.</CardDescription>
        </CardHeader>
        <div className="px-6 pb-6">
          <Link href="/dashboard" className={cn(buttonVariants(), "font-bold")}>
            Go to dashboard
          </Link>
        </div>
      </Card>
    );
  }

  const filters = { domain: first(sp.domain), difficulty: first(sp.difficulty), sponsor: first(sp.sponsor), q: first(sp.q) };
  const [problems, options, chosen, roundOne] = await Promise.all([
    listProblemStatements(team.trackId, filters),
    problemFilterOptions(team.trackId),
    getTeamProblem(team.problemStatementId),
    getRoundOne(team.trackId),
  ]);

  const isLeader = team.leaderId === user.id;
  const paid = team.paymentStatus === "PAID";
  const deadlinePassed = roundOne ? new Date() >= roundOne.closesAt : false;
  const canChoose = isLeader && paid && !team.abstractLockedAt && !deadlinePassed;

  let notice: React.ReactNode = null;
  if (!paid) {
    notice = isLeader ? (
      <>
        Complete your team&apos;s payment to choose a problem statement.{" "}
        <Link href="/dashboard/checkout" className="font-semibold text-yrc-crimson hover:underline">
          Go to checkout
        </Link>
      </>
    ) : (
      "Your team lead needs to complete payment before your team can choose a problem statement."
    );
  } else if (team.abstractLockedAt) {
    notice = "Your idea abstract is locked, so your problem statement is final.";
  } else if (deadlinePassed) {
    notice = "Problem selection closed when Round 1 ended.";
  } else if (!isLeader) {
    notice = "Only your team lead can lock in a problem statement. You can browse them here.";
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{team.track.name} track</h2>
          {roundOne && !deadlinePassed && (
            <p className="text-sm text-muted-foreground">Choose by {IST(roundOne.closesAt)}. Slots are first come, first served.</p>
          )}
        </div>
        <Link href="/dashboard" className="text-sm font-semibold text-muted-foreground hover:text-foreground">
          ← Back to dashboard
        </Link>
      </div>

      {chosen && (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="chosen-problem">
          Your team&apos;s problem statement: <span className="font-bold">{chosen.code} — {chosen.title}</span>
        </p>
      )}
      {notice && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm" data-testid="problems-notice">
          {notice}
        </p>
      )}

      <ProblemFilters options={options} />
      <ProblemList problems={problems} chosenId={team.problemStatementId} canChoose={canChoose} />
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function ProblemsPage(props: PageProps<"/dashboard/problems">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProblemsContent {...props} />
    </Suspense>
  );
}
