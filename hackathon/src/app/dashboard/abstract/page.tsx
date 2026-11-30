import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAbstractState } from "@/lib/abstract/abstract";
import { AbstractView } from "@/lib/abstract/render";
import { getUserAndTeam } from "@/lib/session-user";
import { cn } from "@/lib/utils";
import { AbstractEditor } from "./abstract-editor";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Idea abstract" };

const IST = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long", timeStyle: "short" }) + " IST";

async function AbstractContent() {
  const { user, team } = await getUserAndTeam();
  if (!team) redirect("/dashboard");
  const state = await getAbstractState(team.id);
  if (!state) redirect("/dashboard");
  const isLeader = team.leaderId === user.id;

  const header = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-bold">
        {team.name} <span className="font-mono text-sm text-muted-foreground">{team.teamCode}</span>
      </h2>
      <Link href="/dashboard" className="text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Back to dashboard
      </Link>
    </div>
  );

  if (!state.paid) {
    return (
      <div className="grid max-w-3xl gap-4">
        {header}
        <Card>
          <CardHeader>
            <CardTitle>Complete payment first</CardTitle>
            <CardDescription>Your team can submit an idea abstract once its registration is paid.</CardDescription>
          </CardHeader>
          {isLeader && (
            <CardContent>
              <Link href="/dashboard/checkout" className={cn(buttonVariants({ size: "lg" }), "h-11 font-bold")}>
                Go to payment
              </Link>
            </CardContent>
          )}
        </Card>
      </div>
    );
  }

  const editable = isLeader && !state.lockedAt && !state.roundClosed;

  return (
    <div className="grid max-w-3xl gap-4">
      {header}

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid gap-1.5">
            <CardTitle>{state.roundName ?? "Round 1"}</CardTitle>
            <CardDescription data-testid="abstract-deadline">
              {state.deadline ? (
                <>
                  {state.roundClosed ? "Closed on " : "Deadline: "}
                  <span className="font-semibold text-foreground">{IST(state.deadline)}</span>
                </>
              ) : (
                "Deadline to be announced."
              )}
            </CardDescription>
          </div>
          {state.lockedAt ? (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900" data-testid="abstract-status">
              Submitted
            </span>
          ) : (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900" data-testid="abstract-status">
              {state.roundClosed ? "Not submitted" : "Draft"}
            </span>
          )}
        </CardHeader>
        <CardContent>
          <div className="rounded-xl bg-muted px-4 py-3 text-sm" data-testid="abstract-problem">
            {state.problem ? (
              <>
                Problem statement: <span className="font-mono font-bold">{state.problem.code}</span> — {state.problem.title}
              </>
            ) : (
              <>
                No problem statement locked yet.{" "}
                <Link href="/dashboard/problems" className="font-semibold text-yrc-crimson hover:underline">
                  Choose one
                </Link>{" "}
                before submitting your abstract.
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your idea</CardTitle>
          <CardDescription>
            {state.lockedAt
              ? `Submitted on ${IST(state.lockedAt)}. It can no longer be changed.`
              : editable
                ? "Describe the problem, your solution and its impact. Save drafts as often as you like; submit once."
                : state.roundClosed
                  ? "The deadline has passed."
                  : "Your team lead writes and submits the abstract."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {editable ? (
            <AbstractEditor initialText={state.text} hasProblem={!!state.problem} />
          ) : state.text ? (
            <AbstractView text={state.text} className="rounded-xl border bg-card px-5 py-2 text-sm" />
          ) : (
            <p className="text-sm text-muted-foreground" data-testid="abstract-empty">
              No abstract has been written yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function AbstractPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AbstractContent />
    </Suspense>
  );
}
