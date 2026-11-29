import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Countdown } from "@/components/landing/countdown";
import { Reveal } from "@/components/landing/reveal";
import { buttonVariants } from "@/components/ui/button";
import { formatINR } from "@/lib/billing/pricing";
import { formatEventDates } from "@/lib/event-format";
import { getPublicEvent, getPublicSchedule, getPublicTracks } from "@/lib/landing-data";
import { CONTACT_EMAIL, FAQS, PRIZES } from "@/lib/landing-content";
import { EVENT } from "@/lib/site";
import { cn } from "@/lib/utils";

const REGISTER_HREF = "/login?next=/dashboard";

function Tbc() {
  return (
    <span className="ml-2 inline-block rounded-full bg-yrc-gold/25 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-yrc-maroon">
      To be confirmed
    </span>
  );
}

function SectionTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-crimson">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-yrc-ink sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-muted-foreground">{children}</p>}
    </div>
  );
}

type HeroFactsProps = { venue: string; opensAt: Date; startsAt: Date; endsAt: Date };

function HeroFacts({ venue, opensAt, startsAt, endsAt }: HeroFactsProps) {
  return (
    <>
      <p className="hero-rise mt-4 text-sm font-semibold text-white/70 [animation-delay:300ms]">
        {formatEventDates(startsAt, endsAt)} · {venue}
      </p>
      <div className="hero-rise mt-10 [animation-delay:380ms]">
        <Countdown opensAt={opensAt.toISOString()} startsAt={startsAt.toISOString()} endsAt={endsAt.toISOString()} />
      </div>
    </>
  );
}

// Shown instantly in the prerendered page; replaced by the dates saved on /admin/setup.
const BUILT_IN_FACTS: HeroFactsProps = {
  venue: EVENT.venue,
  opensAt: new Date(EVENT.registrationOpensAt),
  startsAt: new Date(EVENT.startsAt),
  endsAt: new Date(EVENT.endsAt),
};

async function LiveHeroFacts() {
  await connection(); // read the database at request time (cached), never during the build
  const e = await getPublicEvent();
  if (!e) return <HeroFacts {...BUILT_IN_FACTS} />;
  return <HeroFacts venue={e.venue} opensAt={e.registrationOpensAt} startsAt={e.startsAt} endsAt={e.endsAt} />;
}

/** "10 Dec 2026" for midnight milestones, otherwise "29 Jan · 9:00 am" (IST). */
function whenLabel(d: Date) {
  const tz = "Asia/Kolkata";
  const time = d.toLocaleTimeString("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const midnight = d.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }) === "00:00";
  return midnight
    ? d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric" })
    : `${d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "short" })} · ${time}`;
}

async function Schedule() {
  await connection();
  const items = await getPublicSchedule();
  return (
    <ol className="relative grid gap-8 border-l-2 border-yrc-gold/60 pl-8" data-testid="schedule">
      {items.map((s, i) => (
        <li key={`${s.title}-${i}`} className="relative">
          <Reveal delay={i * 60}>
            <span className="absolute -left-[41px] top-1 size-4 rounded-full border-4 border-background bg-yrc-crimson shadow" />
            <p className="text-xs font-black uppercase tracking-widest text-yrc-crimson">{whenLabel(s.at)}</p>
            <h3 className="mt-1 text-lg font-bold">{s.title}</h3>
            <p className="text-sm text-muted-foreground">{s.detail}</p>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

async function Tracks() {
  await connection(); // read the database at request time (cached), never during the build
  const tracks = await getPublicTracks();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {tracks.map((t, i) => (
        <Reveal key={t.slug} delay={i * 120}>
          <article className="group relative h-full overflow-hidden rounded-3xl border bg-card p-8 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-yrc-maroon/10">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-yrc-crimson via-yrc-maroon to-yrc-gold" />
            <h3 className="text-xl font-extrabold text-yrc-maroon">{t.name}</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t.description.replace("[Placeholder] ", "")}</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Fee</dt>
                <dd className="mt-1 text-lg font-extrabold" data-testid="track-fee">
                  {formatINR(t.basePricePaise)}
                  <span className="text-xs font-semibold text-muted-foreground"> {t.pricingMode === "PER_MEMBER" ? "/ member" : "/ team"}</span>
                </dd>
                <dd className="text-[11px] text-muted-foreground">+ {t.gstPercent}% GST</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Team size</dt>
                <dd className="mt-1 text-lg font-extrabold">
                  {t.minTeamSize === t.maxTeamSize ? t.maxTeamSize : `${t.minTeamSize}–${t.maxTeamSize}`} members
                </dd>
              </div>
            </dl>
            {t.description.startsWith("[Placeholder]") && <Tbc />}
          </article>
        </Reveal>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), "hidden font-semibold sm:inline-flex")}>
          Sign in
        </Link>
        <Link href={REGISTER_HREF} className={cn(buttonVariants({ size: "lg" }), "font-bold")}>
          Register
        </Link>
      </SiteHeader>

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="relative isolate overflow-hidden bg-yrc-ink text-white">
          <div className="glow-drift pointer-events-none absolute -top-56 left-1/2 -z-10 size-[52rem] rounded-full bg-yrc-crimson/45 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.07)_1px,transparent_0)] [background-size:28px_28px]" />
          <div className="mx-auto max-w-5xl px-4 pb-24 pt-20 text-center sm:px-6 sm:pt-28">
            <span className="hero-rise inline-block rounded-full bg-yrc-gold px-4 py-1.5 text-xs font-black uppercase tracking-widest text-yrc-ink">
              YRC EEC Flagship Event · 24 Hours
            </span>
            <h1 className="hero-rise mt-6 text-5xl font-extrabold tracking-tight [animation-delay:120ms] sm:text-7xl">
              YRC Hackathon <span className="bg-gradient-to-r from-yrc-gold to-white bg-clip-text text-transparent">2027</span>
            </h1>
            <p className="hero-rise mx-auto mt-5 max-w-2xl text-lg text-white/80 [animation-delay:220ms]">
              24 hours of building for health, humanity and community — hosted by the Youth Red Cross, Easwari Engineering College.
            </p>
            <Suspense fallback={<HeroFacts {...BUILT_IN_FACTS} />}>
              <LiveHeroFacts />
            </Suspense>
            <div className="hero-rise mt-10 flex flex-col items-center justify-center gap-3 [animation-delay:460ms] sm:flex-row">
              <Link
                href={REGISTER_HREF}
                className={cn(buttonVariants({ size: "lg" }), "h-12 w-full bg-yrc-gold px-8 text-base font-black text-yrc-ink hover:bg-yrc-gold/90 sm:w-auto")}
              >
                Register your team
              </Link>
              <a href="#tracks" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 w-full border-white/30 bg-transparent px-8 text-base font-bold text-white hover:bg-white/10 hover:text-white sm:w-auto")}>
                Explore tracks
              </a>
            </div>
          </div>
          <div className="border-t border-white/10 bg-black/20">
            <dl className="mx-auto grid max-w-5xl grid-cols-2 gap-px px-4 sm:grid-cols-4 sm:px-6">
              {[
                ["24 hrs", "Non-stop building"],
                ["2 tracks", "Health & open innovation"],
                ["Meals", "Through the night"],
                ["Certificates", "For every participant"],
              ].map(([v, l]) => (
                <div key={l} className="px-2 py-6 text-center">
                  <dt className="text-xl font-extrabold text-yrc-gold">{v}</dt>
                  <dd className="mt-1 text-xs text-white/60">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── About ── */}
        <section id="about" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <Reveal>
            <SectionTitle eyebrow="Why we're hosting it" title="Code with compassion">
              The Youth Red Cross of Easwari Engineering College runs blood donation camps, first-aid drives, beach clean-ups and disaster
              response training. YRC Hackathon 2027 invites builders to take those causes further with technology — in one intense,
              24-hour sprint on our campus.
            </SectionTitle>
          </Reveal>
        </section>

        {/* ── Tracks ── */}
        <section id="tracks" className="bg-secondary/50 py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Reveal>
              <SectionTitle eyebrow="Tracks" title="Pick your challenge">
                Each track has its own fee and team size. Problem statements are revealed to registered teams.
              </SectionTitle>
            </Reveal>
            <Suspense fallback={<div className="grid gap-6 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-64 animate-pulse rounded-3xl bg-muted" />)}</div>}>
              <Tracks />
            </Suspense>
          </div>
        </section>

        {/* ── Schedule ── */}
        <section id="schedule" className="mx-auto max-w-4xl px-4 py-24 sm:px-6">
          <Reveal>
            <SectionTitle eyebrow="Schedule" title="From sign-up to showtime" />
          </Reveal>
          <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-muted" />}>
            <Schedule />
          </Suspense>
        </section>

        {/* ── Prizes ── */}
        <section id="prizes" className="bg-yrc-ink py-24 text-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Reveal>
              <div className="mx-auto mb-12 max-w-2xl text-center">
                <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-gold">Prizes</p>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Worth staying up for</h2>
                <p className="mt-4 text-white/60">The prize pool will be announced soon.</p>
              </div>
            </Reveal>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PRIZES.map((p, i) => (
                <Reveal key={p.title} delay={i * 90}>
                  <div className="h-full rounded-3xl border border-white/10 bg-white/5 p-6 text-center transition hover:border-yrc-gold/50 hover:bg-white/10">
                    <div className="text-4xl font-black text-yrc-gold">{p.place}</div>
                    <h3 className="mt-2 font-bold">{p.title}</h3>
                    <p className="mt-1 text-sm text-white/60">{p.detail}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
          <Reveal>
            <SectionTitle eyebrow="FAQ" title="Questions, answered" />
          </Reveal>
          <div className="grid gap-3">
            {FAQS.map((f) => (
              <details key={f.q} className="group rounded-2xl border bg-card px-5 py-4 open:shadow-md">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {f.q}
                  <span className="text-xl text-yrc-crimson transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                  {f.placeholder && <Tbc />}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Sponsors / contact ── */}
        <section id="sponsors" className="border-t bg-secondary/50 py-20">
          <Reveal className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-yrc-crimson">Sponsors &amp; partners</p>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Help us build for humanity</h2>
            <p className="mt-3 text-muted-foreground">
              Interested in sponsoring a track, mentoring, or judging? Write to{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-yrc-crimson hover:underline">
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </Reveal>
        </section>
      </main>

      {/* Sticky mobile CTA */}
      <div className="sticky bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur sm:hidden">
        <Link href={REGISTER_HREF} className={cn(buttonVariants({ size: "lg" }), "h-12 w-full text-base font-black")}>
          Register Now
        </Link>
      </div>
      <SiteFooter />
    </div>
  );
}
