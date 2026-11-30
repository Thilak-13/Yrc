"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Award, EyeOff, Megaphone, ScrollText, Trash2 } from "lucide-react";
import { addAwardAction, issueCertificatesAction, removeAwardAction, setResultsPublishedAction } from "@/app/admin/results/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/team/fields";
import { cn } from "@/lib/utils";

type Team = { id: string; teamCode: string; name: string; trackName: string; finalist: boolean };

export function AwardForm({ teams, suggestions, nextRank }: { teams: Team[]; suggestions: string[]; nextRank: number }) {
  const router = useRouter();
  const [teamId, setTeamId] = useState("");
  const [title, setTitle] = useState("");
  const [rank, setRank] = useState(String(nextRank));
  const [pending, startTransition] = useTransition();
  const finalists = teams.filter((t) => t.finalist);
  const others = teams.filter((t) => !t.finalist);
  return (
    <form
      className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5rem_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await addAwardAction({ teamId, title, rank: Number(rank) || undefined });
          if (!res.ok) return void toast.error(res.error);
          toast.success("Award added.");
          setTitle("");
          setRank(String(Number(rank) + 1));
          router.refresh();
        });
      }}
      data-testid="award-form"
    >
      <label className="grid gap-1.5 text-sm font-semibold">
        Team
        <select className={cn(selectClass, "h-10")} value={teamId} onChange={(e) => setTeamId(e.target.value)} required>
          <option value="">Choose a team…</option>
          {finalists.length > 0 && (
            <optgroup label="Finalists">
              {finalists.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.teamCode} · {t.name}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={finalists.length ? "Other teams" : "Teams"}>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.teamCode} · {t.name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold">
        Award
        <Input value={title} onChange={(e) => setTitle(e.target.value)} list="award-suggestions" placeholder="e.g. Winner" className="h-10 bg-white" required maxLength={60} />
        <datalist id="award-suggestions">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold">
        Order
        <Input value={rank} onChange={(e) => setRank(e.target.value)} type="number" min={1} max={99} className="h-10 bg-white text-center" />
      </label>
      <Button type="submit" size="lg" className="h-10 gap-1.5 rounded-xl px-4 font-bold" disabled={pending || !teamId || !title.trim()}>
        <Award className="size-4" aria-hidden /> Add award
      </Button>
    </form>
  );
}

export function RemoveAwardButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-muted-foreground hover:text-destructive"
      aria-label={`Remove ${label}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await removeAwardAction(id);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Award removed.");
          router.refresh();
        })
      }
    >
      <Trash2 className="size-4" aria-hidden />
    </Button>
  );
}

export function PublishResultsButton({ published, awards }: { published: boolean; awards: number }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="lg"
      variant={published ? "outline" : "default"}
      // When published, the button sits on the dark "live" card, so it needs light text.
      className={cn(
        "h-11 gap-2 rounded-xl px-5 font-bold",
        published && "border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white",
        confirming && "ring-4 ring-yrc-gold/50",
      )}
      disabled={pending || (!published && awards === 0)}
      data-testid="publish-results"
      onClick={() => {
        if (!confirming) return setConfirming(true);
        startTransition(async () => {
          const res = await setResultsPublishedAction(!published);
          setConfirming(false);
          if (!res.ok) return void toast.error(res.error);
          toast.success(published ? "Results are private again." : "Results are live on the winners page.");
          router.refresh();
        });
      }}
    >
      {published ? <EyeOff className="size-4" aria-hidden /> : <Megaphone className="size-4" aria-hidden />}
      {pending ? "Saving…" : confirming ? (published ? "Confirm: hide results" : "Confirm: publish results") : published ? "Hide results" : "Publish results"}
    </Button>
  );
}

export function IssueCertificatesForm({ checkedIn }: { checkedIn: number }) {
  const router = useRouter();
  const [participation, setParticipation] = useState<"checked-in" | "all-paid">(checkedIn > 0 ? "checked-in" : "all-paid");
  const [notify, setNotify] = useState(true);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-4" data-testid="issue-form">
      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-1 font-semibold text-yrc-ink">Participation certificates go to</legend>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name="participation" checked={participation === "checked-in"} onChange={() => setParticipation("checked-in")} className="size-4 accent-yrc-maroon" />
          Everyone who checked in at the gate <span className="text-muted-foreground">({checkedIn})</span>
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name="participation" checked={participation === "all-paid"} onChange={() => setParticipation("all-paid")} className="size-4 accent-yrc-maroon" />
          Every member of a paid team
        </label>
      </fieldset>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="size-4 accent-yrc-maroon" />
        Email each new certificate to its recipient
      </label>
      <p className="text-xs text-muted-foreground">Finalist, winner, judge and mentor certificates are included. Running this again only adds what&apos;s missing.</p>
      <Button
        type="button"
        size="lg"
        className="h-11 w-fit gap-2 rounded-xl px-5 font-bold"
        disabled={pending}
        data-testid="issue-certificates"
        onClick={() =>
          startTransition(async () => {
            const res = await issueCertificatesAction({ participation, notify });
            if (!res.ok) return void toast.error(res.error);
            toast.success(res.result.created ? `Issued ${res.result.created} new certificates.` : "Everyone already has their certificates.");
            router.refresh();
          })
        }
      >
        <ScrollText className="size-4" aria-hidden /> {pending ? "Issuing…" : "Issue certificates"}
      </Button>
    </div>
  );
}
