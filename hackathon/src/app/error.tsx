"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";

/** Shown instead of a blank screen if a page fails to load; "Try again" re-renders it. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" tabIndex={-1} className="outline-none app-backdrop flex min-h-dvh flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-crimson">Something went wrong</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-yrc-ink">We couldn&apos;t load this page</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        It&apos;s probably temporary. Try again, and if it keeps happening, write to{" "}
        <a href="mailto:yrc@eec.srmrmp.edu.in" className="font-semibold text-yrc-maroon hover:underline">
          yrc@eec.srmrmp.edu.in
        </a>
        {error.digest ? ` with reference ${error.digest}` : ""}.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={reset} className="btn-maroon-premium inline-flex h-11 items-center justify-center gap-2 rounded-xl px-6 font-bold">
          <RotateCcw className="size-4" aria-hidden /> Try again
        </button>
        <Link href="/" className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 font-bold text-yrc-maroon ring-1 ring-black/10 hover:bg-secondary">
          Event home
        </Link>
      </div>
    </main>
  );
}
