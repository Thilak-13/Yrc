import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { redirect } from "next/navigation";
import { TeamForm } from "@/components/team/team-form";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { getUserAndTeam } from "@/lib/session-user";
import { getActiveTracks } from "@/lib/teams/queries";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Register your team" };

async function NewTeamContent() {
  const { user, team } = await getUserAndTeam();
  if (team || registrationState(await getEventSettings()) !== "OPEN") redirect("/dashboard");
  const tracks = await getActiveTracks();
  return (
    <div className="grid gap-2">
      <TeamForm mode="create" tracks={tracks} leaderEmail={user.email} />
      <p className="mt-3 text-sm text-muted-foreground">Participant profiles and submitted files are removed 30 days after the event ends. Payment totals and anonymised results are retained.</p>
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function NewTeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewTeamContent />
    </Suspense>
  );
}
