"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Sideways-scrolling wrapper for wide tables. Only when its content really overflows (usually on
 * phones) does it become a labelled region that keyboard users can focus and scroll, with a hint;
 * on wide screens it adds no extra tab stop.
 */
export function ScrollRegion({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScrollable(el.scrollWidth > el.clientWidth + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      role={scrollable ? "region" : undefined}
      aria-label={scrollable ? label : undefined}
      tabIndex={scrollable ? 0 : undefined}
      className={cn("overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yrc-crimson", className)}
    >
      {scrollable && hint && <p className="sticky left-0 px-4 pb-1 pt-3 text-xs font-medium text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}
