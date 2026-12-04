"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/team/fields";
import type { ProblemCard } from "@/lib/problems/queries";
import { cn } from "@/lib/utils";
import { lockProblem, releaseProblem } from "./actions";

type Options = { domains: string[]; difficulties: string[]; sponsors: string[] };

/** Filter bar backed by URL search params, so filtered views are shareable and survive refresh. */
export function ProblemFilters({ options }: { options: Options }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  const select = (key: string, label: string, values: string[]) =>
    values.length > 0 && (
      <select
        aria-label={`Filter by ${label.toLowerCase()}`}
        className={cn(selectClass, "sm:w-44")}
        value={params.get(key) ?? ""}
        onChange={(e) => set(key, e.target.value)}
      >
        <option value="">All {key === "difficulty" ? "difficulties" : `${label.toLowerCase()}s`}</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    );

  return (
    <form
      role="search"
      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap"
      onSubmit={(e) => {
        e.preventDefault();
        set("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
      }}
    >
      <Input
        name="q"
        defaultValue={params.get("q") ?? ""}
        placeholder="Search code or title…"
        aria-label="Search problem statements"
        className="h-10 sm:w-64"
        onBlur={(e) => set("q", e.target.value.trim())}
      />
      {select("domain", "Domain", options.domains)}
      {select("difficulty", "Difficulty", options.difficulties)}
      {select("sponsor", "Sponsor", options.sponsors)}
      {(params.get("q") || params.get("domain") || params.get("difficulty") || params.get("sponsor")) && (
        <Button type="button" variant="ghost" className="h-10" onClick={() => router.replace(pathname, { scroll: false })}>
          Clear filters
        </Button>
      )}
    </form>
  );
}

/** Renders stored markdown as escaped plain-text paragraphs (no raw HTML is ever injected). */
function PlainParagraphs({ text }: { text: string }) {
  const paras = text
    .replace(/\*\*|__|`/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div className="grid gap-2 text-sm leading-relaxed text-muted-foreground">
      {paras.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

export function ProblemList({
  problems,
  chosenId,
  canChoose,
}: {
  problems: ProblemCard[];
  chosenId: string | null;
  /** Leader of a paid team, before the abstract lock and Round 1 deadline. */
  canChoose: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(p: ProblemCard) {
    startTransition(async () => {
      const res = await lockProblem(p.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.data?.switchedFrom ? `Switched from ${res.data.switchedFrom} to ${p.code}.` : `${p.code} is locked in for your team.`);
      router.refresh();
    });
  }

  function release() {
    startTransition(async () => {
      const res = await releaseProblem();
      if (!res.ok) return void toast.error(res.error);
      toast.success("Problem statement released.");
      router.refresh();
    });
  }

  if (problems.length === 0) {
    return <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">No problem statements match these filters.</p>;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2" data-testid="problem-list">
      {problems.map((p) => {
        const mine = p.id === chosenId;
        return (
          <Card key={p.id} data-testid="problem-card" data-code={p.code} className={cn(mine && "border-yrc-maroon ring-2 ring-yrc-maroon/20")}>
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold tracking-widest text-yrc-crimson">{p.code}</span>
                <Badge variant="secondary">{p.domain}</Badge>
                {p.difficulty && <Badge variant="outline">{p.difficulty}</Badge>}
                {p.sponsor && <Badge variant="outline">Sponsor: {p.sponsor}</Badge>}
              </div>
              <CardTitle className="text-lg font-extrabold leading-snug">{p.title}</CardTitle>
              <CardDescription data-testid="slots">
                {p.slotsLeft === null ? (
                  "Open to any number of teams"
                ) : p.isFull && !mine ? (
                  <span className="font-semibold text-destructive">Full — all {p.maxTeams} slots taken</span>
                ) : (
                  `${p.slotsLeft} of ${p.maxTeams} slots left`
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <PlainParagraphs text={p.descriptionMarkdown} />
              {mine ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Badge className="h-7 bg-emerald-100 px-3 font-bold text-emerald-900">Your choice</Badge>
                  {canChoose && (
                    <Button variant="ghost" size="sm" disabled={pending} onClick={release}>
                      Release
                    </Button>
                  )}
                </div>
              ) : (
                canChoose && (
                  <Button
                    className="w-fit font-bold"
                    variant={chosenId ? "outline" : "default"}
                    disabled={pending || p.isFull}
                    onClick={() => choose(p)}
                  >
                    {p.isFull ? "Full" : chosenId ? `Switch to ${p.code}` : `Lock ${p.code}`}
                  </Button>
                )
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
