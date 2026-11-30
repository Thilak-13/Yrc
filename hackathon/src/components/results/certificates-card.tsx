import { BadgeCheck, Download, Medal, ScrollText, Trophy } from "lucide-react";
import { CATEGORY_TITLE, linkedInAddUrl, type CertificateView } from "@/lib/results/certificates";
import { cn } from "@/lib/utils";

const ICON = { WINNER: Trophy, FINALIST: Medal, PARTICIPATION: ScrollText, JUDGE: BadgeCheck, MENTOR: BadgeCheck } as const;

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/** The signed-in person's certificates, with download, verification and LinkedIn links. */
export function CertificatesCard({ certs }: { certs: CertificateView[] }) {
  if (certs.length === 0) return null;
  return (
    <section className="card-premium hairline-top p-5 sm:p-6" aria-labelledby="certs-heading" data-testid="certificates">
      <h2 id="certs-heading" className="text-lg font-extrabold tracking-tight text-yrc-ink">
        Your {certs.length === 1 ? "certificate" : "certificates"}
      </h2>
      <p className="text-sm text-muted-foreground">Download them, or share the verification link: anyone can check it&apos;s genuine.</p>
      <ul className="mt-4 grid gap-3">
        {certs.map((c) => {
          const Icon = ICON[c.category];
          return (
            <li key={c.id} className="flex flex-col gap-3 rounded-2xl bg-secondary/50 p-4 ring-1 ring-black/[0.04] sm:flex-row sm:items-center">
              <span
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-xl",
                  c.category === "WINNER" ? "bg-gradient-to-br from-yrc-gold to-amber-500 text-yrc-ink" : "bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-yrc-ink">
                  {CATEGORY_TITLE[c.category]}
                  {c.awardTitle && <span className="text-yrc-crimson"> · {c.awardTitle}</span>}
                </span>
                <span className="block font-mono text-xs text-muted-foreground">{c.certCode}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                <a href={`/api/certificates/${c.certCode}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-b from-yrc-crimson to-yrc-maroon px-3 text-sm font-bold text-white" data-testid="certificate-download">
                  <Download className="size-4" aria-hidden /> Download
                </a>
                <a href={`/verify/${c.certCode}`} className="inline-flex h-9 items-center rounded-lg bg-white px-3 text-sm font-semibold ring-1 ring-black/10 hover:bg-secondary">
                  Verify
                </a>
                <a href={linkedInAddUrl(c, appUrl())} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-lg bg-white px-3 text-sm font-semibold text-[#0a66c2] ring-1 ring-black/10 hover:bg-secondary">
                  Add to LinkedIn
                </a>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
