import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPassForUser, passQrSvg, type EntitlementType } from "@/lib/pass/issue";
import { getUserAndTeam } from "@/lib/session-user";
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

  const svg = await passQrSvg(pass.token);
  const diet = pass.member.dietaryPref ? DIET[pass.member.dietaryPref] : null;

  return (
    <div className="mx-auto grid max-w-md gap-6 print:max-w-none">
      <Card className="overflow-hidden print:border-2 print:border-black print:shadow-none" data-testid="pass-card">
        <div className="h-2 bg-gradient-to-r from-yrc-crimson via-yrc-maroon to-yrc-gold print:bg-black" />
        <CardHeader className="text-center">
          <CardDescription className="text-xs font-black uppercase tracking-[0.25em] text-yrc-crimson print:text-black">
            YRC Hackathon 2027 · Event pass
          </CardDescription>
          <CardTitle className="text-2xl font-extrabold" data-testid="pass-name">
            {pass.member.fullName}
          </CardTitle>
          <CardDescription>
            <span className="font-mono font-bold text-foreground" data-testid="pass-team-code">
              {pass.team.teamCode}
            </span>{" "}
            · {pass.team.name} · {pass.team.trackName}
          </CardDescription>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {diet && (
              <Badge variant="outline" className={cn("h-6 border px-2.5 font-bold", diet.className)} data-testid="pass-diet">
                {diet.label}
              </Badge>
            )}
            {pass.member.tshirtSize && (
              <Badge variant="outline" className="h-6 px-2.5 font-bold">
                T-shirt {pass.member.tshirtSize}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid justify-items-center gap-3">
          <div
            role="img"
            aria-label={`QR code event pass for ${pass.member.fullName}`}
            data-testid="pass-qr"
            className="w-full max-w-[18rem] rounded-2xl bg-white p-3 ring-1 ring-border [&_svg]:h-auto [&_svg]:w-full print:max-w-[12cm] print:ring-0"
            // Generated server-side by the qrcode library from our own signed token.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="text-center text-xs text-muted-foreground">
            If the scanner can&apos;t read it, give the volunteer this code:
            <span className="mt-1 block font-mono text-base font-bold tracking-wider text-foreground" data-testid="pass-short-code">
              {pass.shortCode}
            </span>
          </p>
        </CardContent>
      </Card>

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
