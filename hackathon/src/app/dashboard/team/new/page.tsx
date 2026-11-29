import { redirect } from "next/navigation";
import { TeamForm } from "@/components/team/team-form";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { getUserAndTeam } from "@/lib/session-user";
import { getActiveTracks } from "@/lib/teams/queries";

export default async function NewTeamPage() {
  const { user, team } = await getUserAndTeam();
  if (team || registrationState(await getEventSettings()) !== "OPEN") redirect("/dashboard");
  const tracks = await getActiveTracks();
  return (
    <div className="grid max-w-3xl gap-2">
      <h2 className="text-lg font-bold">Register your team</h2>
      <TeamForm mode="create" tracks={tracks} leaderEmail={user.email} />
    </div>
  );
}
