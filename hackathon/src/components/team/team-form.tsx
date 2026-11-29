"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createTeam, updateTeam } from "@/app/dashboard/team/actions";
import { formatINR } from "@/lib/billing/pricing";
import { Field, PersonInputs, emptyPerson, selectClass, type PersonFields } from "./fields";

export type TrackOption = {
  id: string;
  name: string;
  description: string;
  pricingMode: "PER_TEAM" | "PER_MEMBER";
  basePricePaise: number;
  minTeamSize: number;
  maxTeamSize: number;
};

type Member = PersonFields & { id?: string; key: string };

export function TeamForm({
  mode,
  tracks,
  leaderEmail,
  initial,
}: {
  mode: "create" | "edit";
  tracks: TrackOption[];
  leaderEmail: string;
  initial?: { name: string; trackId: string; leader: PersonFields; members: (PersonFields & { id: string })[] };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [name, setName] = useState(initial?.name ?? "");
  const [trackId, setTrackId] = useState(initial?.trackId ?? tracks[0]?.id ?? "");
  const [leader, setLeader] = useState<PersonFields>(initial?.leader ?? { ...emptyPerson(), email: leaderEmail });
  const [members, setMembers] = useState<Member[]>(initial?.members.map((m) => ({ ...m, key: m.id })) ?? []);

  const track = tracks.find((t) => t.id === trackId);
  const size = members.length + 1;
  const canAdd = track ? size < track.maxTeamSize : false;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const strip = ({ email, ...rest }: PersonFields) => (void email, rest);
    const payload = {
      name,
      trackId,
      leader: strip(leader),
      members: members.map(({ key, ...m }) => (void key, m)),
    };
    startTransition(async () => {
      const res = mode === "create" ? await createTeam(payload) : await updateTeam(payload);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      toast.success(mode === "create" ? "Team registered! Next: choose add-ons and pay." : "Team updated.");
      router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Team</CardTitle>
          <CardDescription>Pick a name and the track you&apos;re competing in.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field id="team-name" label="Team name" error={errors.name}>
            <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} maxLength={40} />
          </Field>
          <Field
            id="team-track"
            label="Track"
            error={errors.trackId}
            hint={
              track
                ? `${track.minTeamSize}–${track.maxTeamSize} members · ${formatINR(track.basePricePaise)} ${track.pricingMode === "PER_MEMBER" ? "per member" : "per team"} + GST`
                : undefined
            }
          >
            <select id="team-track" className={selectClass} value={trackId} onChange={(e) => setTrackId(e.target.value)}>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>You (team lead)</CardTitle>
          <CardDescription>The team lead registers the team and pays for everyone.</CardDescription>
        </CardHeader>
        <CardContent>
          <PersonInputs prefix="leader" value={{ ...leader, email: leaderEmail }} onChange={setLeader} errors={errors} emailLocked />
        </CardContent>
      </Card>

      {members.map((m, i) => (
        <Card key={m.key} data-testid="member-card">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="grid gap-1.5">
              <CardTitle>Member {i + 2}</CardTitle>
              <CardDescription>They&apos;ll see the team when they sign in with this email.</CardDescription>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setMembers(members.filter((x) => x.key !== m.key))}>
              Remove
            </Button>
          </CardHeader>
          <CardContent>
            <PersonInputs
              prefix={`members.${i}`}
              value={m}
              onChange={(v) => setMembers(members.map((x) => (x.key === m.key ? { ...x, ...v } : x)))}
              errors={errors}
            />
          </CardContent>
        </Card>
      ))}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={!canAdd}
          onClick={() => setMembers([...members, { ...emptyPerson(), key: crypto.randomUUID() }])}
        >
          + Add member {track ? `(${size}/${track.maxTeamSize})` : ""}
        </Button>
        <Button type="submit" size="lg" className="h-11 px-8 font-bold" disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? "Register team" : "Save changes"}
        </Button>
      </div>
      {track && size < track.minTeamSize && (
        <p className="text-sm text-muted-foreground">
          {track.name} needs at least {track.minTeamSize} members. Add {track.minTeamSize - size} more, or share your invite code after registering.
        </p>
      )}
    </form>
  );
}
