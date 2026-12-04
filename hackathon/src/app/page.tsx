import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  Code2,
  CreditCard,
  HeartPulse,
  Lightbulb,
  MapPin,
  Rocket,
  Timer,
  Trophy,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Countdown } from "@/components/landing/countdown";
import { Reveal } from "@/components/landing/reveal";
import { formatINR } from "@/lib/billing/pricing";
import { formatEventDates, formatISTDate } from "@/lib/event-format";
import { getPublicEvent, getPublicSchedule, getPublicTracks } from "@/lib/landing-data";
import { CONTACT_EMAIL, FAQS, PRIZES } from "@/lib/landing-content";
import { EVENT } from "@/lib/site";
import { cn } from "@/lib/utils";
import { isLocalDemo } from "@/lib/demo";

const REGISTER_HREF = "/login?next=/dashboard";

const SECTIONS = [
  { href: "#why", label: "Why join" },
  { href: "#how", label: "How it works" },
  { href: "#tracks", label: "Tracks" },
  { href: "#schedule", label: "Schedule" },
  { href: "#prizes", label: "Prizes" },
  { href: "#faq", label: "FAQ" },
];

function Tbc({ dark }: { dark?: boolean }) {
  return (
    <span
      className={cn(
        "ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider",
        dark ? "bg-white/10 text-yrc-gold" : "bg-yrc-gold/25 text-yrc-maroon",
      )}
    >
      To be confirmed
    </span>
  );
}

function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={cn("text-xs font-black uppercase tracking-[0.3em]", dark ? "text-yrc-gold" : "text-yrc-crimson")}>{children}</p>;
}

function SectionTitle({ eyebrow, title, children, dark }: { eyebrow: string; title: string; children?: React.ReactNode; dark?: boolean }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
      <h2 className={cn("mt-3 text-3xl font-extrabold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]", dark ? "text-white" : "text-yrc-ink")}>{title}</h2>
      {children && <p className={cn("mt-4 text-base leading-relaxed", dark ? "text-white/65" : "text-muted-foreground")}>{children}</p>}
    </div>
  );
}

/* ───────────── Hero facts (dates, venue, status, countdown) ───────────── */

type Facts = { venue: string; opensAt: Date; closesAt: Date; startsAt: Date; endsAt: Date; resultsPublished?: boolean };

function statusOf(f: Facts, now: number) {
  if (now < f.opensAt.getTime()) return { live: false, text: `Registration opens ${formatISTDate(f.opensAt)}` };
  if (now <= f.closesAt.getTime()) return { live: true, text: `Registration open · closes ${formatISTDate(f.closesAt)}` };
  return { live: false, text: "Registration closed" };
}

function HeroFacts({ f, now }: { f: Facts; now: number | null }) {
  const status = now === null ? null : statusOf(f, now);
  return (
    <>
      {/* Icons sit inline with their text, so a long venue wraps as one centred line group on phones. */}
      <div className="hero-rise mx-auto mt-7 flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-medium text-white/75 [animation-delay:260ms]">
        <span className="text-balance">
          <CalendarDays className="mr-1.5 inline size-4 align-[-3px] text-yrc-gold" aria-hidden />
          {formatEventDates(f.startsAt, f.endsAt)}
        </span>
        <span className="text-balance">
          <MapPin className="mr-1.5 inline size-4 align-[-3px] text-yrc-gold" aria-hidden />
          {f.venue}
        </span>
        <span className="text-balance">
          <Timer className="mr-1.5 inline size-4 align-[-3px] text-yrc-gold" aria-hidden />
          24 hours, on campus
        </span>
      </div>
      <div className="hero-rise mt-10 [animation-delay:340ms]">
        <Countdown opensAt={f.opensAt.toISOString()} startsAt={f.startsAt.toISOString()} endsAt={f.endsAt.toISOString()} />
      </div>
      {status && (
        <p className="hero-rise mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-white/85 [animation-delay:420ms]" data-testid="registration-status">
          <span className={cn("size-2 rounded-full", status.live ? "animate-pulse bg-emerald-400" : "bg-yrc-gold")} aria-hidden />
          {status.text}
        </p>
      )}
      {f.resultsPublished && (
        <p className="hero-rise mt-4 [animation-delay:460ms]">
          <Link href="/winners" className="btn-gold-premium inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-black" data-testid="winners-link">
            <Trophy className="size-3.5" aria-hidden /> Results are out: meet the winners <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </p>
      )}
    </>
  );
}

// First paint uses the built-in dates; the dates saved on /admin/setup stream in a moment later.
const BUILT_IN: Facts = {
  venue: EVENT.venue,
  opensAt: new Date(EVENT.registrationOpensAt),
  closesAt: new Date("2027-01-20T23:59:00+05:30"),
  startsAt: new Date(EVENT.startsAt),
  endsAt: new Date(EVENT.endsAt),
};

/** Request-time loader (not a component): the saved dates plus the current time. */
async function loadHeroFacts(): Promise<{ f: Facts; now: number }> {
  await connection(); // request time only: never touch the database during the build
  const e = await getPublicEvent();
  const f: Facts = e
    ? { venue: e.venue, opensAt: e.registrationOpensAt, closesAt: e.registrationClosesAt, startsAt: e.startsAt, endsAt: e.endsAt, resultsPublished: Boolean(e.resultsPublishedAt) }
    : BUILT_IN;
  return { f, now: Date.now() };
}

async function LiveHeroFacts() {
  const { f, now } = await loadHeroFacts();
  return <HeroFacts f={f} now={now} />;
}

/* ───────────── Tracks ───────────── */

const TRACK_ICON: Record<string, typeof HeartPulse> = { "health-humanitarian": HeartPulse, "open-innovation": Lightbulb };

async function Tracks() {
  await connection();
  const tracks = await getPublicTracks();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {tracks.map((t, i) => {
        const Icon = TRACK_ICON[t.slug] ?? Code2;
        return (
          <Reveal key={t.slug} delay={i * 120}>
            <article className="card-premium hairline-top group relative h-full overflow-hidden p-7 transition duration-300 hover:-translate-y-1 hover:shadow-premium-lg sm:p-8">
              <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-yrc-gold/15 blur-2xl transition group-hover:bg-yrc-gold/25" />
              <div className="relative flex items-start justify-between gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white shadow-md">
                  <Icon className="size-6" aria-hidden />
                </span>
                {t.description.startsWith("[Placeholder]") && <Tbc />}
              </div>
              <h3 className="relative mt-5 text-xl font-extrabold tracking-tight text-yrc-ink">{t.name}</h3>
              <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{t.description.replace("[Placeholder] ", "")}</p>
              <dl className="relative mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-secondary/60 p-4 text-sm">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Fee</dt>
                  <dd className="mt-1 text-xl font-extrabold text-yrc-maroon" data-testid="track-fee">
                    {formatINR(t.basePricePaise)}
                    <span className="text-xs font-semibold text-muted-foreground"> {t.pricingMode === "PER_MEMBER" ? "/ member" : "/ team"}</span>
                  </dd>
                  <dd className="text-[11px] text-muted-foreground">{t.gstPercent > 0 ? `+ ${t.gstPercent}% GST` : "No GST"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Team size</dt>
                  <dd className="mt-1 text-xl font-extrabold text-yrc-ink">
                    {t.minTeamSize === t.maxTeamSize ? t.maxTeamSize : `${t.minTeamSize}–${t.maxTeamSize}`}
                    <span className="text-xs font-semibold text-muted-foreground"> members</span>
                  </dd>
                </div>
              </dl>
              <Link href="/login?next=/dashboard/team/new" className="relative mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-yrc-crimson hover:gap-2.5 hover:text-yrc-maroon">
                Register for this track <ArrowRight className="size-4 transition-all" aria-hidden />
              </Link>
            </article>
          </Reveal>
        );
      })}
    </div>
  );
}

/* ───────────── Schedule ───────────── */

/** "10 Dec 2026" for midnight milestones, otherwise "29 Jan · 9:00 am" (IST). */
function whenLabel(d: Date) {
  const tz = "Asia/Kolkata";
  const time = d.toLocaleTimeString("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const midnight = d.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }) === "00:00";
  return midnight
    ? d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric" })
    : `${d.toLocaleDateString("en-GB", { timeZone: tz, day: "numeric", month: "short" })} · ${time}`;
}

/** Request-time loader (not a component): schedule items plus the current time. */
async function loadSchedule() {
  await connection();
  return { items: await getPublicSchedule(), now: Date.now() };
}

async function Schedule() {
  const { items, now } = await loadSchedule();
  const nextIndex = items.findIndex((s) => s.at.getTime() > now);
  return (
    <ol className="relative grid gap-5 before:absolute before:bottom-3 before:left-[19px] before:top-3 before:w-px before:bg-gradient-to-b before:from-yrc-gold before:via-yrc-crimson/40 before:to-transparent" data-testid="schedule">
      {items.map((s, i) => {
        const past = s.at.getTime() <= now;
        const next = i === nextIndex;
        return (
          <li key={`${s.title}-${i}`} className="relative pl-14">
            <Reveal delay={i * 60}>
              <span
                className={cn(
                  "absolute left-0 top-1 grid size-10 place-items-center rounded-full border-4 border-background shadow",
                  past ? "bg-emerald-600 text-white" : next ? "bg-yrc-gold text-yrc-ink" : "bg-yrc-crimson text-white",
                )}
                aria-hidden
              >
                {past ? <Check className="size-4" /> : <span className="text-xs font-black">{i + 1}</span>}
              </span>
              <div className={cn("card-premium p-5", next && "ring-2 ring-yrc-gold")}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-black uppercase tracking-widest text-yrc-crimson">{whenLabel(s.at)}</p>
                  {next && <span className="rounded-full bg-yrc-gold/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yrc-maroon">Up next</span>}
                  {past && <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Done</span>}
                </div>
                <h3 className="mt-1 text-lg font-bold text-yrc-ink">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.detail}</p>
              </div>
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}

/* ───────────── Page ───────────── */

const WHY = [
  { icon: HeartPulse, title: "Build for real causes", text: "Blood donation, first aid, disaster relief and community health — problems YRC volunteers meet every year." },
  { icon: Timer, title: "24 hours on campus", text: "One focused sprint at Easwari Engineering College, from opening bell to final pitch." },
  { icon: Users, title: "Mentors and judges", text: "Get feedback at the mid-point review and pitch your build to a jury." },
  { icon: Utensils, title: "Fed through the night", text: "Meals, midnight snacks and an overnight rest area you can add when you register." },
];

const HOW = [
  { icon: UserPlus, title: "Register your team", text: "Sign in with your email, pick a track and add teammates — or share an invite link." },
  { icon: CreditCard, title: "Pay securely", text: "UPI, cards or netbanking right on this page. Your receipt is ready for reimbursement." },
  { icon: Lightbulb, title: "Pick a problem & pitch your idea", text: "Choose a problem statement and submit your idea abstract before Round 1 closes." },
  { icon: Rocket, title: "Build for 24 hours", text: "Show your QR pass at the gate, build overnight, and pitch at the finale." },
];

const MARQUEE = ["24-hour build", "Health & humanitarian tech", "Open innovation", "Mentors on campus", "Meals through the night", "Judged in three rounds", "Prizes to be announced"];

const PODIUM = ["from-[#fff4c2] via-[#ebd86e] to-[#c9a227]", "from-[#f4f4f5] via-[#d4d4d8] to-[#a1a1aa]", "from-[#f6d7b5] via-[#d29a63] to-[#9a5b2c]"];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader nav={SECTIONS} tone="dark">
        <Link href="/login" className="hidden rounded-full px-3 py-1.5 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white sm:inline-flex">
          Sign in
        </Link>
        <Link href={REGISTER_HREF} className="btn-gold-premium btn-shine inline-flex h-9 items-center rounded-full px-4 text-sm font-black">
          Register
        </Link>
      </SiteHeader>

      <main id="main" tabIndex={-1} className="outline-none flex-1">
        {/* ── Hero ── */}
        <section className="bg-grain relative isolate -mt-16 overflow-hidden bg-yrc-ink pt-16 text-white">
          <div className="glow-drift pointer-events-none absolute -top-64 left-1/2 -z-10 size-[56rem] rounded-full bg-yrc-crimson/50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 -left-32 -z-10 size-[30rem] rounded-full bg-yrc-gold/10 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.08)_1px,transparent_0)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_75%)]" />
          <div className="mx-auto max-w-5xl px-4 pb-20 pt-20 text-center sm:px-6 sm:pb-24 sm:pt-28">
            <span className="hero-rise glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.25em] text-yrc-gold">
              <Award className="size-3.5" aria-hidden /> YRC EEC flagship event
            </span>
            <h1 className="hero-rise mt-7 text-[3.2rem] font-extrabold leading-[0.95] tracking-tight [animation-delay:120ms] sm:text-8xl">
              YRC Hackathon <span className="text-gold-gradient">2027</span>
            </h1>
            <p className="hero-rise mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/75 [animation-delay:200ms] sm:text-xl">
              24 hours of building for health, humanity and community — hosted by the Youth Red Cross, Easwari Engineering College.
            </p>
            <Suspense fallback={<HeroFacts f={BUILT_IN} now={null} />}>
              <LiveHeroFacts />
            </Suspense>
            <div className="hero-rise mt-10 flex flex-col items-center justify-center gap-3 [animation-delay:480ms] sm:flex-row">
              <Link href={REGISTER_HREF} className="btn-gold-premium btn-shine inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl px-8 text-base font-black sm:w-auto">
                Register your team <ArrowRight className="size-5" aria-hidden />
              </Link>
              <a href="#how" className="glass inline-flex h-13 w-full items-center justify-center rounded-2xl px-8 text-base font-bold text-white transition hover:bg-white/10 sm:w-auto">
                How it works
              </a>
            </div>
          </div>
          <div className="relative border-t border-white/10 bg-black/20">
            <dl className="mx-auto grid max-w-5xl grid-cols-2 px-4 sm:grid-cols-4 sm:px-6">
              {[
                ["24 hrs", "Non-stop building"],
                ["2 tracks", "Health & open innovation"],
                ["On campus", "EEC, Ramapuram"],
                ["3 rounds", "Idea · prototype · final"],
              ].map(([v, l]) => (
                <div key={l} className="px-2 py-6 text-center">
                  <dt className="text-gold-gradient text-xl font-extrabold sm:text-2xl">{v}</dt>
                  <dd className="mt-1 text-xs text-white/55">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── Marquee ── */}
        <div className="overflow-hidden border-y border-yrc-gold/30 bg-gradient-to-r from-yrc-maroon via-yrc-crimson to-yrc-maroon py-3" aria-hidden>
          <div className="animate-marquee flex w-max gap-10 whitespace-nowrap text-sm font-black uppercase tracking-[0.25em] text-yrc-gold">
            {[...MARQUEE, ...MARQUEE].map((m, i) => (
              <span key={i} className="flex items-center gap-10">
                {m} <span className="text-white/40">✦</span>
              </span>
            ))}
          </div>
        </div>

        {/* ── Why join ── */}
        <section id="why" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
          <Reveal>
            <SectionTitle eyebrow="Why join" title="Code with compassion">
              The Youth Red Cross of EEC runs blood donation camps, first-aid drives, beach clean-ups and disaster-response training. This
              hackathon invites builders to take those causes further with technology.
            </SectionTitle>
          </Reveal>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WHY.map((w, i) => (
              <Reveal key={w.title} delay={i * 90}>
                <div className="card-premium h-full p-6 transition hover:-translate-y-0.5 hover:shadow-premium-lg">
                  <span className="grid size-11 place-items-center rounded-xl bg-yrc-gold/25 text-yrc-maroon">
                    <w.icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-bold text-yrc-ink">{w.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{w.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ── How it works (the participant journey) ── */}
        <section id="how" className="bg-grain relative scroll-mt-20 overflow-hidden bg-yrc-ink py-24 text-white">
          <div className="pointer-events-none absolute -right-40 top-0 size-[30rem] rounded-full bg-yrc-crimson/30 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <Reveal>
              <SectionTitle dark eyebrow="How it works" title="From sign-up to showtime in four steps">
                Everything happens on this site — registration, payment, your idea and your event pass.
              </SectionTitle>
            </Reveal>
            <ol className="grid gap-5 md:grid-cols-4">
              {HOW.map((h, i) => (
                <li key={h.title}>
                  <Reveal delay={i * 110} className="h-full">
                    <div className="glass relative h-full rounded-3xl p-6">
                      <span className="text-gold-gradient text-5xl font-black leading-none">{String(i + 1).padStart(2, "0")}</span>
                      <h.icon className="absolute right-6 top-6 size-6 text-white/40" aria-hidden />
                      <h3 className="mt-5 text-lg font-bold">{h.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/65">{h.text}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Tracks ── */}
        <section id="tracks" className="scroll-mt-20 py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Reveal>
              <SectionTitle eyebrow="Tracks" title="Pick your challenge">
                Each track has its own fee and team size. Problem statements are revealed to registered teams.
              </SectionTitle>
            </Reveal>
            <Suspense fallback={<div className="grid gap-6 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-80 animate-pulse rounded-3xl bg-muted" />)}</div>}>
              <Tracks />
            </Suspense>
          </div>
        </section>

        {/* ── Schedule ── */}
        <section id="schedule" className="scroll-mt-20 bg-secondary/50 py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <Reveal>
              <SectionTitle eyebrow="Schedule" title="Key dates" />
            </Reveal>
            <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-muted" />}>
              <Schedule />
            </Suspense>
          </div>
        </section>

        {/* ── Prizes ── */}
        <section id="prizes" className="bg-grain relative scroll-mt-20 overflow-hidden bg-yrc-ink py-24 text-white">
          <div className="pointer-events-none absolute left-1/2 top-0 size-[40rem] -translate-x-1/2 rounded-full bg-yrc-gold/10 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <Reveal>
              <SectionTitle dark eyebrow="Prizes" title="Worth staying up for">
                {isLocalDemo() ? "Sample awards for testing — no real prize commitment." : "The prize pool will be announced soon."}
              </SectionTitle>
            </Reveal>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PRIZES.map((p, i) => (
                <Reveal key={p.title} delay={i * 90}>
                  <div className="glass h-full rounded-3xl p-6 text-center transition hover:-translate-y-1 hover:bg-white/10">
                    <span
                      className={cn(
                        "mx-auto grid size-16 place-items-center rounded-2xl bg-gradient-to-br text-2xl font-black text-yrc-ink shadow-lg",
                        PODIUM[i] ?? "from-yrc-crimson to-yrc-maroon text-white",
                      )}
                    >
                      {i < 3 ? p.place : <Trophy className="size-7 text-white" aria-hidden />}
                    </span>
                    <h3 className="mt-4 font-bold">{p.title}</h3>
                    <p className="mt-1 text-sm text-white/60">
                      {p.detail}
                      {p.placeholder && i === PRIZES.length - 1 && <Tbc dark />}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6">
          <Reveal>
            <SectionTitle eyebrow="FAQ" title="Questions, answered" />
          </Reveal>
          <div className="grid gap-3">
            {FAQS.map((f) => (
              <details key={f.q} className="card-premium group px-5 py-4 open:shadow-premium-lg">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-yrc-ink">
                  {f.q}
                  <ChevronDown className="size-5 shrink-0 text-yrc-crimson transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                  {f.placeholder && <Tbc />}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Final call to action ── */}
        <section className="px-4 pb-24 sm:px-6">
          <Reveal className="bg-grain relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink px-6 py-16 text-center text-white shadow-premium-lg sm:px-12">
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-yrc-gold/20 blur-3xl" />
            <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to build something that matters?</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-white/75">
              Register your team, pick a problem, and spend 24 hours turning an idea into something real. Sponsors, mentors and judges:
              write to{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-yrc-gold hover:underline">
                {CONTACT_EMAIL}
              </a>
              .
            </p>
            <Link href={REGISTER_HREF} className="btn-gold-premium btn-shine relative mt-8 inline-flex h-12 items-center gap-2 rounded-2xl px-8 text-base font-black">
              Register your team <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Reveal>
        </section>
      </main>

      {/* Sticky call to action on phones */}
      <aside aria-label="Register" className="sticky bottom-0 z-30 border-t border-black/5 bg-background/90 p-3 backdrop-blur-xl sm:hidden">
        <Link href={REGISTER_HREF} className="btn-gold-premium flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-black">
          Register your team <ArrowRight className="size-5" aria-hidden />
        </Link>
      </aside>
      <SiteFooter />
    </div>
  );
}
