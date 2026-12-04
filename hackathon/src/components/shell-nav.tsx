"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Titles for pages that share one layout (and therefore one AppShell). The layout can't
 * know which child page is showing, so the title follows the URL on the client.
 */
const PAGES: Record<string, { title: string; description?: string }> = {
  "/dashboard": { title: "My team", description: "Your registration, step by step." },
  "/dashboard/team/new": { title: "Register your team", description: "You'll be the team lead. Add teammates now or invite them later." },
  "/dashboard/team/edit": { title: "Edit your team", description: "Changes are possible until your team pays." },
  "/dashboard/checkout": { title: "Checkout", description: "Choose meals and extras, then pay securely in this page." },
  "/dashboard/problems": { title: "Problem statements", description: "Pick the challenge your team will build for." },
  "/dashboard/abstract": { title: "Idea abstract", description: "Tell the judges what you plan to build." },
  "/dashboard/submissions": { title: "Submissions", description: "Every round, its deadline and your team's entry." },
  "/judge": { title: "Judging", description: "Score entries round by round. Blind rounds hide who's who." },
  "/admin/results": { title: "Results", description: "Choose the awards and announce the winners." },
  "/admin/finale": { title: "Run the finale", description: "Set the pitch order and control the shared stage timer." },
  "/admin/judging": { title: "Shortlist", description: "Rank each round's entries, correct for harsh or generous judges, and choose who goes through." },
  "/dashboard/pass": { title: "My pass", description: "Show this QR code at the gate and the food counter." },
  "/admin/setup": { title: "Event setup", description: "Dates, tracks, fees, add-ons, problem statements and rounds." },
  "/admin/people": { title: "People & roles", description: "Give volunteers, judges and mentors their access." },
};

export function ShellTitle({ fallback }: { fallback: string }) {
  const pathname = usePathname();
  const page = PAGES[pathname];
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight text-yrc-ink sm:text-3xl">{page?.title ?? fallback}</h1>
      {page?.description && <p className="mt-1 text-sm text-muted-foreground">{page.description}</p>}
    </div>
  );
}

/**
 * The current tab is the longest link that prefixes the URL, so /admin/people highlights
 * "People" (not "Admin"), and pages without their own tab, like the team form and checkout,
 * highlight their parent ("My team").
 */
function activeHref(hrefs: string[], pathname: string) {
  return hrefs
    .filter((h) => pathname === h || pathname.startsWith(`${h}/`))
    .sort((a, b) => b.length - a.length)[0];
}

export function ShellNav({ links }: { links: { href: string; label: string; short?: string }[] }) {
  const pathname = usePathname();
  const current = activeHref(
    links.map((l) => l.href),
    pathname,
  );
  const activeRef = useRef<HTMLAnchorElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  // On phones the row scrolls sideways; keep the current section's tab in view.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  // Fade whichever edge has more tabs beyond it, so it's clear the row scrolls.
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => setEdges({ left: row.scrollLeft > 4, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 4 });
    const frame = requestAnimationFrame(update);
    row.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(row);
    return () => {
      cancelAnimationFrame(frame);
      row.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);
  return (
    <nav aria-label="Sections" className="relative border-b border-black/[0.06] bg-white/70 backdrop-blur">
      {/* One line on every screen; on phones the row scrolls sideways instead of wrapping. */}
      <div ref={rowRef} className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 py-2 [scrollbar-width:none] sm:px-4">
        {links.map((l) => {
          const active = l.href === current;
          return (
            <Link
              key={l.href}
              href={l.href}
              ref={active ? activeRef : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors sm:px-3.5",
                active ? "bg-yrc-maroon text-white shadow-sm" : "text-muted-foreground hover:bg-black/5 hover:text-foreground",
              )}
            >
              {l.short ? (
                <>
                  <span className="sm:hidden">{l.short}</span>
                  <span className="hidden sm:inline">{l.label}</span>
                </>
              ) : (
                l.label
              )}
            </Link>
          );
        })}
      </div>
      <span aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-white to-transparent transition-opacity", edges.left ? "opacity-100" : "opacity-0")} />
      <span aria-hidden className={cn("pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent transition-opacity", edges.right ? "opacity-100" : "opacity-0")} />
    </nav>
  );
}
