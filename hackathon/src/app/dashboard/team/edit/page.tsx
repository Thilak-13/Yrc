import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { redirect } from "next/navigation";
import { TeamForm } from "@/components/team/team-form";
import type { PersonFields } from "@/components/team/fields";
import { getUserAndTeam } from "@/lib/session-user";
import { getActiveTracks } from "@/lib/teams/queries";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Edit your team" };

async function EditTeamContent() {
  const { user, team } = await getUserAndTeam();
  if (!team || team.leaderId !== user.id || team.paymentStatus !== "UNPAID") redirect("/dashboard");
  const tracks = await getActiveTracks();

  const toFields = (m: (typeof team.members)[number]): PersonFields => ({
    fullName: m.fullName,
    email: m.email,
    phone: m.phone ?? "",
    institution: m.institution ?? "",
    dietaryPref: m.dietaryPref ?? "VEG",
    tshirtSize: (m.tshirtSize as PersonFields["tshirtSize"]) ?? "M",
    githubUsername: m.githubUsername ?? "",
  });
  const leader = team.members.find((m) => m.isLeader)!;

  return (
    <div className="grid gap-2">
      <TeamForm
        mode="edit"
        tracks={tracks}
        leaderEmail={user.email}
        initial={{
          name: team.name,
          trackId: team.trackId,
          leader: toFields(leader),
          members: team.members.filter((m) => !m.isLeader).map((m) => ({ ...toFields(m), id: m.id })),
        }}
      />
    </div>
  );
}

// Reads the session at request time, so the page streams in behind its own boundary: every
// way of reaching it (menu, buttons, filters) shows the placeholder at once (Cache Components).
export default function EditTeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditTeamContent />
    </Suspense>
  );
}
