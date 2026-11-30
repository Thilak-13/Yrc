import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { ExternalLink, Trophy } from "lucide-react";
import { db } from "@/db";
import { entitlements, eventSettings } from "@/db/schema";
import { AwardForm, IssueCertificatesForm, PublishResultsButton, RemoveAwardButton } from "@/components/admin/results-controls";
import { AdminSkeleton } from "@/components/page-skeleton";
import { formatISTDateTime } from "@/lib/event-format";
import { AWARD_SUGGESTIONS, awardCandidates, listAwards } from "@/lib/results/awards";
import { CATEGORY_LABEL, certificateCounts, type CertificateCategory } from "@/lib/results/certificates";
import { cn } from "@/lib/utils";

async function load() {
  await connection();
  const [awardRows, teams, counts, [settings], checkedIn] = await Promise.all([
    listAwards(),
    awardCandidates(),
    certificateCounts(),
    db.select({ publishedAt: eventSettings.resultsPublishedAt }).from(eventSettings),
    db.$count(entitlements, and(eq(entitlements.entitlementType, "GATE_CHECKIN"), isNotNull(entitlements.redeemedAt))),
  ]);
  return { awardRows, teams, counts, publishedAt: settings?.publishedAt ?? null, checkedIn };
}

async function Results() {
  const { awardRows, teams, counts, publishedAt, checkedIn } = await load();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const nextRank = (awardRows.at(-1)?.rank ?? 0) + 1;
  return (
    <div className="grid gap-6">
      <section
        className={cn(
          "flex flex-col gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between",
          publishedAt ? "bg-grain relative overflow-hidden bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink text-white shadow-premium-lg" : "card-premium hairline-top",
        )}
        data-testid="results-status"
      >
        <div className="flex items-start gap-4">
          <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", publishedAt ? "bg-white/10 text-yrc-gold" : "bg-yrc-gold/30 text-yrc-maroon")}>
            <Trophy className="size-6" aria-hidden />
          </span>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">{publishedAt ? "Results are live" : "Results are private"}</h2>
            <p className={cn("text-sm", publishedAt ? "text-white/80" : "text-muted-foreground")}>
              {publishedAt
                ? `Published ${formatISTDateTime(publishedAt)} IST on the public winners page.`
                : "Add the awards, then publish them at the closing ceremony. The winners page stays private until then."}
            </p>
            <Link href="/winners" target="_blank" className={cn("mt-1 inline-flex items-center gap-1 text-sm font-bold hover:underline", publishedAt ? "text-yrc-gold" : "text-yrc-crimson")}>
              Open the winners page <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
        <PublishResultsButton published={Boolean(publishedAt)} awards={awardRows.length} />
      </section>

      <section className="card-premium grid gap-5 p-5 sm:p-6" aria-labelledby="awards-title">
        <div>
          <h2 id="awards-title" className="text-lg font-extrabold text-yrc-ink">
            Awards
          </h2>
          <p className="text-sm text-muted-foreground">The first three in order sit on the podium. Finalists are listed first.</p>
        </div>
        {awardRows.length > 0 && (
          <ol className="divide-y divide-black/5 rounded-2xl ring-1 ring-black/5" data-testid="awards">
            {awardRows.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-4 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-sm font-black tabular-nums text-yrc-maroon">{a.rank}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-yrc-ink">{a.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    <span className="font-mono text-yrc-crimson">{a.teamCode}</span> · {a.teamName} · {a.trackName}
                    {!a.consent && " · project links hidden (no showcase consent)"}
                  </span>
                </span>
                <RemoveAwardButton id={a.id} label={`${a.title} for ${a.teamName}`} />
              </li>
            ))}
          </ol>
        )}
        <AwardForm teams={teams} suggestions={AWARD_SUGGESTIONS} nextRank={nextRank} />
      </section>

      <section className="card-premium grid gap-5 p-5 sm:p-6" aria-labelledby="certs-title">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 id="certs-title" className="text-lg font-extrabold text-yrc-ink">
            Certificates
          </h2>
          <Link href="/verify" target="_blank" className="text-sm font-bold text-yrc-crimson hover:underline">
            Public verification page
          </Link>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-6" data-testid="certificate-counts">
          {(["PARTICIPATION", "FINALIST", "WINNER", "JUDGE", "MENTOR"] as CertificateCategory[]).map((c) => (
            <div key={c} className="rounded-2xl bg-secondary/50 px-4 py-3">
              <dt className="text-xs font-semibold text-muted-foreground">{CATEGORY_LABEL[c]}</dt>
              <dd className="text-2xl font-black tabular-nums text-yrc-ink">{counts[c]}</dd>
            </div>
          ))}
          <div className="rounded-2xl bg-yrc-maroon px-4 py-3 text-white">
            <dt className="text-xs font-semibold text-white/80">Total</dt>
            <dd className="text-2xl font-black tabular-nums">{total}</dd>
          </div>
        </dl>
        <IssueCertificatesForm checkedIn={checkedIn} />
      </section>
    </div>
  );
}

export default function AdminResultsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Results />
    </Suspense>
  );
}
