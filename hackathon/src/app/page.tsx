import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { EVENT } from "@/lib/site";
import { cn } from "@/lib/utils";

// Interim landing page. The full showcase (countdown, tracks, prizes, schedule, FAQs) is Phase 3.
export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "font-bold")}>
          Sign in
        </Link>
      </SiteHeader>
      <main className="relative flex flex-1 items-center overflow-hidden bg-yrc-ink text-white">
        <div className="pointer-events-none absolute -top-40 left-1/2 size-[44rem] -translate-x-1/2 rounded-full bg-yrc-crimson/40 blur-3xl" />
        <div className="relative mx-auto max-w-4xl px-4 py-24 text-center sm:px-6">
          <span className="inline-block rounded-full bg-yrc-gold px-4 py-1.5 text-xs font-black uppercase tracking-widest text-yrc-ink">
            Flagship Event · 24 Hours
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl">{EVENT.name}</h1>
          <p className="mt-4 text-lg text-white/80">29–30 January 2027 · {EVENT.venue}</p>
          <p className="mt-2 text-sm text-white/60">Registration opens 10 December 2026</p>
          <div className="mt-10 flex justify-center">
            <Link
              href="/login"
              className={cn(buttonVariants({ size: "lg" }), "h-12 bg-yrc-gold px-8 text-base font-black text-yrc-ink hover:bg-yrc-gold/90")}
            >
              Register Now
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
