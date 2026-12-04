import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Mail, MapPin } from "lucide-react";
import { YRC_SITE_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader({
  children,
  nav,
  tone = "light",
}: {
  children?: React.ReactNode;
  /** In-page section links (landing page), shown from tablet width up. */
  nav?: { href: string; label: string }[];
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b backdrop-blur-xl backdrop-saturate-150",
        dark ? "border-white/10 bg-yrc-ink/70 text-white" : "border-black/[0.06] bg-background/80",
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-yrc-maroon focus:shadow-premium-lg"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex min-w-0 items-center gap-3">
          <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-black/10">
            <Image src="/yrc-logo.png" alt="" width={36} height={36} priority />
          </span>
          <span className="min-w-0 leading-tight">
            <span className={cn("block truncate text-sm font-extrabold tracking-tight", dark ? "text-white" : "text-yrc-maroon")}>
              YRC Hackathon 2027
            </span>
            <span className={cn("block truncate text-[11px] font-medium", dark ? "text-white/60" : "text-muted-foreground")}>
              Hosted by Youth Red Cross, EEC
            </span>
          </span>
        </Link>
        {nav && (
          <nav aria-label="Page sections" className="hidden items-center gap-1 lg:flex">
            {nav.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
                  dark ? "text-white/75 hover:bg-white/10 hover:text-white" : "text-muted-foreground hover:bg-black/5 hover:text-foreground",
                )}
              >
                {n.label}
              </a>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-grain relative overflow-hidden bg-yrc-ink text-sm text-white/70">
      <div className="pointer-events-none absolute -bottom-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-yrc-crimson/20 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-white/20">
              <Image src="/yrc-logo.png" alt="" width={40} height={40} />
            </span>
            <span>
              <span className="block text-base font-extrabold tracking-tight text-white">YRC Hackathon 2027</span>
              <span className="block text-xs font-semibold uppercase tracking-[0.2em] text-yrc-gold">Flagship event</span>
            </span>
          </div>
          <p className="mt-4 max-w-sm leading-relaxed">
            A 24-hour hackathon hosted by the Youth Red Cross of Easwari Engineering College — building for health, humanity and
            community.
          </p>
        </div>
        <div>
          <h2 className="text-xs font-black uppercase tracking-[0.25em] text-yrc-gold">Reach us</h2>
          <ul className="mt-4 grid gap-3">
            <li className="flex gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden />
              <span>Easwari Engineering College, Bharathi Salai, Ramapuram, Chennai 600089</span>
            </li>
            <li className="flex gap-2">
              <Mail className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden />
              <a href="mailto:yrc@eec.srmrmp.edu.in" className="hover:text-yrc-gold">
                yrc@eec.srmrmp.edu.in
              </a>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-black uppercase tracking-[0.25em] text-yrc-gold">More from YRC</h2>
          <ul className="mt-4 grid gap-3">
            <li>
              <a href={YRC_SITE_URL} className="inline-flex items-center gap-1 font-semibold text-white hover:text-yrc-gold">
                Youth Red Cross, EEC website <ArrowUpRight className="size-3.5" aria-hidden />
              </a>
            </li>
            <li>
              <a href="https://instagram.com/youth_red_cross_eec" className="inline-flex items-center gap-1 hover:text-yrc-gold">
                Instagram @youth_red_cross_eec <ArrowUpRight className="size-3.5" aria-hidden />
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 Youth Red Cross, Easwari Engineering College. · <Link href="/finale" className="underline">Live finale</Link></p>
          <a href={YRC_SITE_URL} className="font-semibold text-white/80 hover:text-yrc-gold">
            ← Back to the YRC website
          </a>
        </div>
      </div>
    </footer>
  );
}
