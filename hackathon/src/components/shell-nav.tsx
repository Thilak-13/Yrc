"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Titles for pages that share one layout (and therefore one AppShell). The layout can't
 * know which child page is showing, so the title follows the URL on the client.
 */
const TITLES: Record<string, string> = {
  "/dashboard": "My team",
  "/dashboard/team/new": "Register your team",
  "/dashboard/team/edit": "Edit your team",
  "/dashboard/checkout": "Checkout",
  "/dashboard/problems": "Problem statements",
  "/dashboard/abstract": "Idea abstract",
  "/dashboard/pass": "My pass",
};

export function ShellTitle({ fallback }: { fallback: string }) {
  const pathname = usePathname();
  return <h1 className="text-2xl font-extrabold tracking-tight text-yrc-maroon sm:text-3xl">{TITLES[pathname] ?? fallback}</h1>;
}

/** "My team" also covers the team form and checkout, which you reach from it. */
function isActive(href: string, pathname: string) {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/dashboard/team") || pathname === "/dashboard/checkout";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function ShellNav({ links }: { links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  // On phones the row scrolls sideways; keep the current section's tab in view.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  return (
    <nav aria-label="Sections" className="border-b border-border/70 bg-card">
      {/* One line on every screen; on phones the row scrolls sideways instead of wrapping. */}
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4">
        {links.map((l) => {
          const active = isActive(l.href, pathname);
          return (
            <Link
              key={l.href}
              href={l.href}
              ref={active ? activeRef : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition-colors",
                active ? "border-yrc-maroon text-yrc-maroon" : "border-transparent text-muted-foreground hover:text-yrc-maroon",
              )}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
