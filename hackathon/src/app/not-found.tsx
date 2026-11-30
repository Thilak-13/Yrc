import Link from "next/link";
import { Compass } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <span className="grid size-16 place-items-center rounded-3xl bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white shadow-premium-lg">
          <Compass className="size-8" aria-hidden />
        </span>
        <p className="mt-6 text-xs font-black uppercase tracking-[0.3em] text-yrc-crimson">Page not found</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-yrc-ink">This page took a wrong turn</h1>
        <p className="mt-3 text-muted-foreground">The link may be old or mistyped. Here&apos;s where you can go instead:</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/" className="btn-maroon-premium inline-flex h-11 items-center justify-center rounded-xl px-6 font-bold">
            Event home
          </Link>
          <Link href="/dashboard" className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 font-bold text-yrc-maroon ring-1 ring-black/10 hover:bg-secondary">
            My dashboard
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
