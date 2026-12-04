import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPassForUser, passQrSvg, type EntitlementType } from "@/lib/pass/issue";
import { getUserAndTeam } from "@/lib/session-user";
import { formatEventDates } from "@/lib/event-format";
import { getEventSettings } from "@/lib/event-settings";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My event pass" };

const ENTITLEMENT_LABEL: Record<EntitlementType, string> = {
  GATE_CHECKIN: "Gate check-in",
  LUNCH: "Lunch (29 Jan)",
  DINNER: "Dinner (29 Jan)",
  MIDNIGHT_SNACK: "Midnight snacks",
  BREAKFAST: "Breakfast (30 Jan)",
  BOARDING: "Overnight rest area",
  MERCH: "Event T-shirt",
};

const DIET = {
  VEG: { label: "Veg", className: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  NON_VEG: { label: "Non-veg", className: "bg-rose-100 text-rose-900 border-rose-300" },
  JAIN: { label: "Jain", className: "bg-amber-100 text-amber-900 border-amber-300" },
} as const;

const ist = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";

async function PassContent() {
  // Claims any seat reserved for this user's email before looking up the pass.
  const { user } = await getUserAndTeam();
  const pass = await getPassForUser(user.id);

  if (pass.state === "NO_TEAM") {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>No event pass yet</CardTitle>
          <CardDescription>Your pass appears here once you&apos;re on a registered, paid team.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "h-11 font-bold")}>
            Go to dashboard
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (pass.state === "UNPAID") {
    return (
      <Card className="max-w-xl" data-testid="pass-unpaid">
        <CardHeader>
          <CardTitle>Your pass unlocks after payment</CardTitle>
          <CardDescription>
            Team <span className="font-semibold">{pass.team.name}</span> ({pass.team.teamCode}) hasn&apos;t completed payment yet. Your team
            lead pays once for everyone; each member then gets their own QR pass here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "h-11 font-bold")}>
            Back to dashboard
          </Link>
        </CardContent>
      </Card>
    );
  }

  const [svg, settings] = await Promise.all([passQrSvg(pass.token), getEventSettings()]);
  const diet = pass.member.dietaryPref ? DIET[pass.member.dietaryPref] : null;

  return (
    <div className="mx-auto grid max-w-md gap-6 print:max-w-none">
      <article className="overflow-hidden rounded-[1.75rem] bg-white shadow-premium-lg ring-1 ring-black/[0.06] print:rounded-none print:shadow-none print:ring-2 print:ring-black" data-testid="pass-card">
        {/* Ticket header */}
        <div className="bg-grain relative overflow-hidden bg-gradient-to-br from-yrc-crimson via-yrc-maroon to-yrc-ink px-6 pb-7 pt-6 text-center text-white print:bg-none print:text-black">
          <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-yrc-gold/25 blur-2xl print:hidden" />
          <p className="relative text-[11px] font-black uppercase tracking-[0.3em] text-yrc-gold print:text-black">YRC Hackathon 2027 · Event pass</p>
          <h2 className="relative mt-3 text-3xl font-extrabold tracking-tight" data-testid="pass-name">
            {pass.member.fullName}
          </h2>
          <p className="relative mt-1 text-sm text-white/75 print:text-black">
            <span className="font-mono font-bold text-white print:text-black" data-testid="pass-team-code">
              {pass.team.teamCode}
            </span>{" "}
            · {pass.team.name} · {pass.team.trackName}
          </p>
          <div className="relative mt-3 flex flex-wrap justify-center gap-2">
            {diet && (
              <Badge variant="outline" className={cn("h-6 border px-2.5 font-bold", diet.className)} data-testid="pass-diet">
                {diet.label}
              </Badge>
            )}
            {pass.member.tshirtSize && (
              <Badge variant="outline" className="h-6 border-white/30 bg-white/10 px-2.5 font-bold text-white print:text-black">
                T-shirt {pass.member.tshirtSize}
              </Badge>
            )}
          </div>
        </div>

        {/* Perforation: notches on both edges and a dashed tear line */}
        <div className="relative h-6 print:hidden" aria-hidden>
          <span className="absolute -left-3 top-0 size-6 rounded-full bg-background ring-1 ring-black/[0.06]" />
          <span className="absolute -right-3 top-0 size-6 rounded-full bg-background ring-1 ring-black/[0.06]" />
          <span className="absolute inset-x-6 top-1/2 border-t-2 border-dashed border-border" />
        </div>

        {/* QR */}
        <div className="grid justify-items-center gap-3 px-6 pb-6">
          <div
            role="img"
            aria-label={`QR code event pass for ${pass.member.fullName}`}
            data-testid="pass-qr"
            className="w-full max-w-[17rem] rounded-2xl bg-white p-3 ring-1 ring-black/10 [&_svg]:h-auto [&_svg]:w-full print:max-w-[12cm] print:ring-0"
            // Generated server-side by the qrcode library from our own signed token.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="text-center text-xs text-muted-foreground">
            If the scanner can&apos;t read it, give the volunteer this code:
            <span className="mt-1 block font-mono text-base font-bold tracking-wider text-foreground" data-testid="pass-short-code">
              {pass.shortCode}
            </span>
          </p>
        </div>

        {/* Ticket footer */}
        <div className="grid grid-cols-2 border-t border-dashed bg-secondary/50 text-center text-xs print:bg-white">
          <div className="border-r border-dashed px-3 py-3">
            <p className="font-bold uppercase tracking-wider text-muted-foreground">When</p>
            <p className="mt-0.5 font-semibold text-yrc-ink">{formatEventDates(settings.startsAt, settings.endsAt)}</p>
          </div>
          <div className="px-3 py-3">
            <p className="font-bold uppercase tracking-wider text-muted-foreground">Where</p>
            <p className="mt-0.5 font-semibold text-yrc-ink">{settings.venue}</p>
          </div>
        </div>
      </article>

      <Card className="print:shadow-none">
        <CardHeader>
          <CardTitle>Your entitlements</CardTitle>
          <CardDescription>Each one can be used once. Volunteers scan your pass to mark it used.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y rounded-xl border" data-testid="entitlement-list">
            {pass.entitlements.map((e) => (
              <li key={e.type} className="flex items-center justify-between gap-3 px-4 py-3 text-sm" data-testid={`entitlement-${e.type}`}>
                <span className="font-medium">{ENTITLEMENT_LABEL[e.type]}</span>
                {e.redeemedAt ? (
                  <span className="text-xs font-semibold text-muted-foreground">Used · {ist(e.redeemedAt)}</span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">Available</span>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="rounded-2xl bg-muted px-5 py-4 text-sm leading-relaxed print:hidden">
        <p className="font-bold">How to use your pass</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Show this at the gate and at the food counter.</li>
          <li>Turn your screen brightness up.</li>
          <li>A screenshot works too, or print this page.</li>
          <li>This pass is personal: every team member has their own.</li>
        </ul>
      </div>
    </div>
  );
}


// The pass reads the session, so it streams in behind its own boundary: opening "My pass"
// shows the placeholder at once instead of waiting on the server (Next.js Cache Components).
export default function PassPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PassContent />
    </Suspense>
  );
}
