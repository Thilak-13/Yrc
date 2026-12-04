import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, CreditCard, QrCode, UserPlus } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { LoginForm } from "./login-form";
import { buttonVariants } from "@/components/ui/button";
import { enabledSocialProviders } from "@/lib/auth";
import { getServerSession } from "@/lib/auth-guard";
import { safeNext } from "@/lib/safe-next";
import { isLayoutPreview, isLocalDemo } from "@/lib/demo";

export const metadata: Metadata = { title: "Sign in" };

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const nextPath = safeNext((await searchParams).next);
  if (isLayoutPreview()) {
    return (
      <section className="card-premium grid w-full max-w-md gap-4 p-6 sm:p-8" aria-labelledby="demo-title">
        <h2 id="demo-title" className="text-2xl font-extrabold text-yrc-ink">Try the participant dashboard</h2>
        <p className="text-sm text-muted-foreground">Use a fictional team to preview the dashboard. No email code is needed.</p>
        <Link href="/demo" className={buttonVariants({ size: "lg", className: "min-h-11" })}>
          Sign in as demo participant
        </Link>
      </section>
    );
  }
  if (await getServerSession()) redirect(nextPath);
  return (
    <div className="w-full max-w-md space-y-4">
      {isLocalDemo() && <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        Demo accounts: <strong>admin@example.test</strong>, <strong>volunteer@example.test</strong>, <strong>judge@example.test</strong>, <strong>mentor@example.test</strong>, <strong>asha@example.test</strong> and <strong>ravi@example.test</strong>. Use another fictional email to register a new team. Your sign-in code appears in the terminal running the demo.
      </p>}
      <LoginForm providers={enabledSocialProviders()} nextPath={nextPath} />
    </div>
  );
}

const PERKS = [
  { icon: UserPlus, text: "Register your team and invite teammates with a link" },
  { icon: CreditCard, text: "Pay securely and download your receipt" },
  { icon: QrCode, text: "Get your personal QR pass for the event" },
];

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
        {/* Brand panel */}
        <section className="bg-grain relative order-2 overflow-hidden rounded-[2rem] bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink p-8 text-white shadow-premium-lg sm:p-10 lg:order-1">
          <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-yrc-gold/20 blur-3xl" />
          <p className="relative text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">YRC EEC flagship event</p>
          <h1 className="relative mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
            YRC Hackathon <span className="text-gold-gradient">2027</span>
          </h1>
          <p className="relative mt-3 inline-flex items-center gap-2 text-sm font-medium text-white/75">
            <CalendarDays className="size-4 text-yrc-gold" aria-hidden /> 29–30 January 2027 · 24 hours on campus
          </p>
          <ul className="relative mt-8 grid gap-3">
            {PERKS.map((p) => (
              <li key={p.text} className="glass flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-yrc-gold/20 text-yrc-gold">
                  <p.icon className="size-4" aria-hidden />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </section>

        {/* Form */}
        <div className="order-1 flex justify-center lg:order-2 lg:justify-start">
          <Suspense fallback={<div className="h-[30rem] w-full max-w-md animate-pulse rounded-3xl bg-muted" />}>
            <LoginContent searchParams={props.searchParams} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
