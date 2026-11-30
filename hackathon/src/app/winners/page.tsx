import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Award, ExternalLink, FolderGit2, ShieldCheck, Trophy } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { formatEventDates, formatISTDate } from "@/lib/event-format";
import { getEventSettings } from "@/lib/event-settings";
import { getPublicResults, type PublicAward } from "@/lib/results/awards";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Winners",
  description: "The winning teams of YRC Hackathon 2027 at Easwari Engineering College, Chennai.",
};

const MEDAL = [
  { ring: "from-yrc-gold to-amber-500", text: "text-yrc-ink", label: "1st" },
  { ring: "from-slate-200 to-slate-400", text: "text-slate-900", label: "2nd" },
  { ring: "from-amber-600 to-amber-800", text: "text-white", label: "3rd" },
];

function Links({ a, dark }: { a: PublicAward; dark?: boolean }) {
  if (!a.repoUrl && !a.demoUrl) return null;
  const cls = cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ring-1", dark ? "bg-white/10 text-white ring-white/20 hover:bg-white/20" : "bg-white text-yrc-maroon ring-black/10 hover:bg-secondary");
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      {a.repoUrl && (
        <a href={a.repoUrl} target="_blank" rel="noreferrer" className={cls}>
          <FolderGit2 className="size-3.5" aria-hidden /> Code
        </a>
      )}
      {a.demoUrl && (
        <a href={a.demoUrl} target="_blank" rel="noreferrer" className={cls}>
          <ExternalLink className="size-3.5" aria-hidden /> Demo
        </a>
      )}
    </div>
  );
}

function Podium({ top }: { top: PublicAward[] }) {
  // Visual order 2 · 1 · 3, with the winner raised in the middle.
  const order = [top[1], top[0], top[2]].map((a, i) => ({ a, place: [1, 0, 2][i] })).filter((x) => x.a);
  return (
    <div className="grid items-end gap-4 md:grid-cols-3" data-testid="podium">
      {order.map(({ a, place }) => (
        <article
          key={a!.id}
          className={cn(
            "card-premium relative flex flex-col items-center p-6 text-center",
            place === 0 ? "bg-grain bg-gradient-to-b from-yrc-crimson via-yrc-maroon to-yrc-ink text-white shadow-premium-lg md:order-2 md:-mb-0 md:pb-10 md:pt-10" : place === 1 ? "md:order-1" : "md:order-3",
          )}
          data-testid="award"
        >
          <span className={cn("grid size-16 place-items-center rounded-full bg-gradient-to-br shadow-lg", MEDAL[place].ring)}>
            <Trophy className={cn("size-8", MEDAL[place].text)} aria-hidden />
          </span>
          <p className={cn("mt-4 text-xs font-black uppercase tracking-[0.25em]", place === 0 ? "text-yrc-gold" : "text-yrc-crimson")}>{a!.title}</p>
          <h3 className={cn("mt-1 font-extrabold tracking-tight", place === 0 ? "text-3xl" : "text-2xl text-yrc-ink")}>{a!.teamName}</h3>
          <p className={cn("mt-1 text-sm", place === 0 ? "text-white/75" : "text-muted-foreground")}>
            {a!.trackName}
            {a!.problem && ` · ${a!.problem}`}
          </p>
          {a!.members && <p className={cn("mt-3 text-sm font-medium", place === 0 ? "text-white/90" : "text-yrc-ink")}>{a!.members.join(" · ")}</p>}
          <Links a={a!} dark={place === 0} />
        </article>
      ))}
    </div>
  );
}

async function Results() {
  await connection();
  const [results, settings] = await Promise.all([getPublicResults(), getEventSettings()]);
  const when = formatEventDates(settings.startsAt, settings.endsAt);

  if (!results) {
    return (
      <section className="bg-grain relative overflow-hidden rounded-3xl bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink px-6 py-16 text-center text-white shadow-premium-lg sm:py-24" data-testid="winners-pending">
        <Trophy className="mx-auto size-12 text-yrc-gold" aria-hidden />
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">The winners are announced at the closing ceremony</h1>
        <p className="mx-auto mt-3 max-w-xl text-white/80">
          {settings.name} runs on {when} at {settings.venue}. Check back after the finale.
        </p>
        <Link href="/" className="btn-gold-premium btn-shine mt-8 inline-flex h-12 items-center rounded-2xl px-6 font-black">
          Back to the hackathon
        </Link>
      </section>
    );
  }

  const top = results.awards.slice(0, 3);
  const rest = results.awards.slice(3);
  return (
    <div className="grid gap-12">
      <section className="text-center">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-yrc-crimson">{when}</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-yrc-ink sm:text-6xl">
          The winners of <span className="text-gold-gradient">{settings.name}</span>
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Twenty-four hours of building for health, humanity and community. Congratulations to every team, and thank you to our judges, mentors and volunteers.
        </p>
      </section>

      <Podium top={top} />

      {rest.length > 0 && (
        <section aria-labelledby="more-awards" className="grid gap-4">
          <h2 id="more-awards" className="text-center text-sm font-black uppercase tracking-[0.25em] text-muted-foreground">
            More awards
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((a) => (
              <article key={a.id} className="card-premium flex flex-col items-center p-5 text-center" data-testid="award">
                <Award className="size-7 text-yrc-crimson" aria-hidden />
                <p className="mt-2 text-xs font-black uppercase tracking-[0.2em] text-yrc-crimson">{a.title}</p>
                <h3 className="mt-1 text-xl font-extrabold text-yrc-ink">{a.teamName}</h3>
                <p className="text-sm text-muted-foreground">{a.trackName}</p>
                {a.members && <p className="mt-2 text-sm text-yrc-ink">{a.members.join(" · ")}</p>}
                <Links a={a} />
              </article>
            ))}
          </div>
        </section>
      )}

      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-yrc-crimson" aria-hidden />
        <span>
          Results published {formatISTDate(results.publishedAt)}. Every certificate can be checked on the{" "}
          <Link href="/verify" className="font-bold text-yrc-crimson hover:underline">
            verification page
          </Link>
          .
        </span>
      </p>
    </div>
  );
}

export default function WinnersPage() {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-muted" />}>
          <Results />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
