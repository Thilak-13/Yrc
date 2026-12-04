import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { isLayoutPreview } from "@/lib/demo";

export const metadata: Metadata = { title: "Demo participant dashboard", robots: { index: false, follow: false } };

async function DemoParticipant() {
  await connection();
  if (!isLayoutPreview()) notFound();

  return (
    <div className="app-backdrop min-h-dvh">
      <SiteHeader />
      <main id="main" className="mx-auto grid max-w-3xl gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight text-yrc-ink">Demo participant dashboard</h1>
          <Link href="/login" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Exit demo</Link>
        </div>
        <section className="card-premium hairline-top grid gap-4 p-5 sm:p-6" aria-labelledby="demo-team-name">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="demo-team-name" className="text-xl font-extrabold text-yrc-ink">Demo Care Connect</h2>
              <p className="mt-1 text-sm text-muted-foreground">Health &amp; Humanitarian Tech</p>
            </div>
            <Badge variant="secondary">Sample registration</Badge>
          </div>
          <ul className="grid gap-2 text-sm">
            <li className="rounded-xl bg-secondary/50 px-4 py-3"><strong>Demo Asha</strong> · Team lead</li>
            <li className="rounded-xl bg-secondary/50 px-4 py-3"><strong>Demo Ravi</strong> · Team member</li>
          </ul>
          <p className="text-sm text-muted-foreground">This is sample data. Team edits, payments, and event passes are unavailable in this preview.</p>
        </section>
      </main>
    </div>
  );
}

export default function DemoPage() {
  return <Suspense fallback={null}><DemoParticipant /></Suspense>;
}
