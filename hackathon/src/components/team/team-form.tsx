"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createTeam, updateTeam } from "@/app/dashboard/team/actions";
import { formatINR, gstOn } from "@/lib/billing/pricing";
import { cn } from "@/lib/utils";
import { Field, PersonInputs, emptyPerson, selectClass, type PersonFields } from "./fields";
import { useFocusFirstError } from "@/lib/form-hooks";

export type TrackOption = {
  id: string;
  name: string;
  description: string;
  pricingMode: "PER_TEAM" | "PER_MEMBER";
  basePricePaise: number;
  gstPercent: number;
  minTeamSize: number;
  maxTeamSize: number;
};

type Member = PersonFields & { id?: string; key: string };

const NEXT_STEPS = [
  "Teammates you list get an email invite, and you get a link to share with anyone else.",
  "Pay once for the whole team, adding meals and extras if you want them.",
  "After payment, pick a problem statement and submit your idea abstract.",
];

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
  useFocusFirstError(errors);
  const [name, setName] = useState(initial?.name ?? "");
  const [trackId, setTrackId] = useState(initial?.trackId ?? tracks[0]?.id ?? "");
  const [leader, setLeader] = useState<PersonFields>(initial?.leader ?? { ...emptyPerson(), email: leaderEmail });
  const [members, setMembers] = useState<Member[]>(initial?.members.map((m) => ({ ...m, key: m.id })) ?? []);

  const track = tracks.find((t) => t.id === trackId);
  const size = members.length + 1;
  const canAdd = track ? size < track.maxTeamSize : false;
  // The same arithmetic checkout uses (registration only; add-ons are chosen there).
  const basePaise = track ? track.basePricePaise * (track.pricingMode === "PER_MEMBER" ? size : 1) : 0;
  const gstPaise = track ? gstOn(basePaise, track.gstPercent) : 0;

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
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start" noValidate>
      <div className="grid min-w-0 gap-6">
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
                  ? `${track.minTeamSize}–${track.maxTeamSize} members · ${formatINR(track.basePricePaise)} ${track.pricingMode === "PER_MEMBER" ? "per member" : "per team"}${track.gstPercent > 0 ? ` + ${track.gstPercent}% GST` : ""}`
                  : undefined
              }
            >
              <select id="team-track" className={selectClass} value={trackId} onChange={(e) => setTrackId(e.target.value)} aria-invalid={!!errors.trackId}>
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
            <CardHeader>
              <CardTitle>Member {i + 2}</CardTitle>
              <CardDescription>They&apos;ll see the team when they sign in with this email.</CardDescription>
              <CardAction>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Remove member ${i + 2}`}
                  onClick={() => setMembers(members.filter((x) => x.key !== m.key))}
                >
                  <X aria-hidden /> Remove
                </Button>
              </CardAction>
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

        <div className="grid justify-items-start gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl border-dashed px-5"
            disabled={!canAdd}
            onClick={() => setMembers([...members, { ...emptyPerson(), key: crypto.randomUUID() }])}
          >
            + Add member {track ? `(${size}/${track.maxTeamSize})` : ""}
          </Button>
          {track && size < track.minTeamSize && (
            <p className="text-sm text-muted-foreground">
              {track.name} needs at least {track.minTeamSize} members. Add {track.minTeamSize - size} more, or share your invite code after registering.
            </p>
          )}
        </div>
      </div>

      <aside className="grid gap-4 lg:sticky lg:top-24">
        <section className="card-premium hairline-top p-5" aria-labelledby="team-summary-title" data-testid="team-summary">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-yrc-crimson">{mode === "create" ? "Your registration" : "Team summary"}</p>
          <h2 id="team-summary-title" className="mt-1 truncate text-xl font-extrabold tracking-tight text-yrc-ink">
            {name.trim() || "Your team"}
          </h2>
          <p className="text-sm text-muted-foreground">{track?.name ?? "Choose a track"}</p>
          {track && (
            <>
              <div className="mt-4">
                <p className="flex justify-between text-xs font-semibold text-muted-foreground">
                  <span>Team size</span>
                  <span data-testid="team-size">
                    {size} of {track.maxTeamSize}
                  </span>
                </p>
                <div className="mt-1.5 flex gap-1" aria-hidden>
                  {Array.from({ length: track.maxTeamSize }, (_, i) => (
                    <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < size ? "bg-yrc-maroon" : "bg-muted")} />
                  ))}
                </div>
              </div>
              <dl className="mt-4 grid gap-2 border-t border-dashed pt-4 text-sm" data-testid="fee-estimate">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    Registration{track.pricingMode === "PER_MEMBER" ? ` · ${size} × ${formatINR(track.basePricePaise)}` : " · per team"}
                  </dt>
                  <dd className="font-semibold tabular-nums">{formatINR(basePaise)}</dd>
                </div>
                {track.gstPercent > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">GST · {track.gstPercent}%</dt>
                    <dd className="font-semibold tabular-nums">{formatINR(gstPaise)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3 border-t pt-2 text-base font-extrabold text-yrc-ink">
                  <dt>Estimated total</dt>
                  <dd className="tabular-nums">{formatINR(basePaise + gstPaise)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">Meals and extras are optional; you choose them at checkout.</p>
            </>
          )}
          <Button type="submit" size="lg" className="mt-5 h-12 w-full rounded-xl text-base font-bold" disabled={pending}>
            {pending ? "Saving…" : mode === "create" ? "Register team" : "Save changes"}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {mode === "create" ? "Nothing is charged yet: you pay on the next step." : "Teammates you add get an email invite."}
          </p>
        </section>

        {mode === "create" && (
          <section className="rounded-2xl bg-white/70 p-5 ring-1 ring-black/[0.06]" aria-labelledby="next-steps-title">
            <h3 id="next-steps-title" className="text-sm font-extrabold text-yrc-ink">
              What happens next
            </h3>
            <ol className="mt-3 grid gap-3 text-sm">
              {NEXT_STEPS.map((step, i) => (
                <li key={step} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-yrc-gold/40 text-xs font-black text-yrc-maroon">{i + 1}</span>
                  <span className="text-muted-foreground">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </aside>
    </form>
  );
}
