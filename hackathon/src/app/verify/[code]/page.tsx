import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CircleAlert, Download, SearchX } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { formatEventDates, formatISTDate } from "@/lib/event-format";
import { getEventSettings } from "@/lib/event-settings";
import { CATEGORY_LABEL, CATEGORY_TITLE, getCertificateByCode } from "@/lib/results/certificates";
import { cn } from "@/lib/utils";
import { VerifyForm } from "../verify-form";

// Shows a person's name, so it stays out of search engines.
export const metadata: Metadata = { title: "Verify a certificate", robots: { index: false, follow: false } };

async function Result({ params }: { params: PageProps<"/verify/[code]">["params"] }) {
  const { code } = await params;
  const [cert, settings] = await Promise.all([getCertificateByCode(decodeURIComponent(code)), getEventSettings()]);

  if (!cert) {
    return (
      <div className="grid gap-5" data-testid="verify-result" data-status="not-found">
        <div className="flex items-start gap-3">
          <SearchX className="mt-1 size-7 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-yrc-ink">No certificate found</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              We couldn&apos;t find a certificate with the code <span className="font-mono font-bold">{decodeURIComponent(code).toUpperCase().slice(0, 20)}</span>. Check the code on the certificate and try again.
            </p>
          </div>
        </div>
        <VerifyForm />
      </div>
    );
  }

  const revoked = Boolean(cert.revokedAt);
  return (
    <div className="grid gap-6" data-testid="verify-result" data-status={revoked ? "revoked" : "valid"}>
      <div
        className={cn(
          "flex items-start gap-4 rounded-2xl p-5",
          revoked ? "bg-amber-50 text-amber-950 ring-1 ring-amber-200" : "bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-premium",
        )}
      >
        {revoked ? <CircleAlert className="size-8 shrink-0" aria-hidden /> : <BadgeCheck className="size-8 shrink-0" aria-hidden />}
        <div>
          <p className="text-xl font-extrabold tracking-tight">{revoked ? "This certificate has been revoked" : "Genuine certificate"}</p>
          <p className={cn("text-sm", revoked ? "text-amber-900" : "text-white/85")}>
            {revoked ? "The organisers withdrew it. It is no longer valid." : `Issued by the Youth Red Cross unit of Easwari Engineering College for ${settings.name}.`}
          </p>
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          ["Awarded to", cert.recipientName],
          ["Certificate", cert.category === "WINNER" && cert.awardTitle ? `${CATEGORY_TITLE[cert.category]} · ${cert.awardTitle}` : CATEGORY_TITLE[cert.category]],
          ["Role", cert.category === "WINNER" && cert.awardTitle ? cert.awardTitle : CATEGORY_LABEL[cert.category]],
          ["Team", cert.teamName ? `${cert.teamName} (${cert.teamCode})` : "—"],
          ["Event", `${settings.name}, ${formatEventDates(settings.startsAt, settings.endsAt)}`],
          ["Issued", formatISTDate(cert.issuedAt)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-secondary/50 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-semibold text-yrc-ink" data-testid={label === "Awarded to" ? "verify-name" : undefined}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed pt-4">
        <p className="font-mono text-sm font-bold text-yrc-crimson">{cert.certCode}</p>
        {!revoked && (
          <a href={`/api/certificates/${cert.certCode}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 gap-1.5 rounded-xl")}>
            <Download className="size-4" aria-hidden /> View the certificate
          </a>
        )}
      </div>
    </div>
  );
}

export default function VerifyPage(props: PageProps<"/verify/[code]">) {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6 sm:py-16">
        <Link href="/verify" className="text-sm font-semibold text-muted-foreground hover:text-foreground">
          ← Check another certificate
        </Link>
        <section className="card-premium hairline-top w-full p-6 sm:p-8">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
            <Result params={props.params} />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
