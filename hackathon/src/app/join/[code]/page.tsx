import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { JoinForm } from "@/components/team/join-form";
import { buttonVariants } from "@/components/ui/button";
import { getServerSession } from "@/lib/auth-guard";
import { getEventSettings, registrationState } from "@/lib/event-settings";
import { claimSeatsByEmail, getInvite, getTeamForUser } from "@/lib/teams/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Join a team" };

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-secondary/60 p-4" data-testid="join-note">
      <p className="font-bold text-yrc-ink">{title}</p>
      <div className="mt-1 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

async function JoinContent({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  const { code } = await params;
  const invite = await getInvite(code);
  if (!invite) {
    return (
      <Note title="This invite link isn't valid">
        Check the link with your team lead, or <Link href="/" className="font-semibold text-yrc-crimson hover:underline">see the event</Link>.
      </Note>
    );
  }

  const session = await getServerSession();
  const header = (
    <div className="flex items-start gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white shadow-md">
        <Users className="size-6" aria-hidden />
      </span>
      <div>
        <p className="text-xs font-black uppercase tracking-[0.25em] text-yrc-crimson">You&apos;re invited</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-yrc-ink" data-testid="invite-team">
          {invite.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {invite.trackName} · led by {invite.leadName} · {invite.memberCount} of {invite.maxTeamSize} members
        </p>
      </div>
    </div>
  );

  let body: React.ReactNode;
  if (!session) {
    body = (
      <>
        <p className="text-sm text-muted-foreground">
          Sign in to join. If {invite.leadName} added your email to the team, use that address and you&apos;ll be in straight away.
        </p>
        <Link href={`/login?next=/join/${invite.inviteCode}`} className={cn(buttonVariants({ size: "lg" }), "h-12 w-full gap-2 rounded-xl text-base font-bold")} data-testid="join-sign-in">
          Sign in to join <ArrowRight className="size-5" aria-hidden />
        </Link>
      </>
    );
  } else {
    await claimSeatsByEmail(session.user.id, session.user.email);
    const mine = await getTeamForUser(session.user.id);
    const reg = registrationState(await getEventSettings());
    if (mine?.id === invite.id) {
      body = (
        <Note title={`You're on ${invite.name}`}>
          <Link href="/dashboard" className="font-semibold text-yrc-crimson hover:underline">Go to your dashboard →</Link>
        </Note>
      );
    } else if (mine) {
      body = (
        <Note title="You're already on another team">
          You&apos;re on {mine.name} ({mine.teamCode}). Each person can be on one team. <Link href="/dashboard" className="font-semibold text-yrc-crimson hover:underline">Your dashboard →</Link>
        </Note>
      );
    } else if (invite.paid) {
      body = <Note title="This team has completed registration">It can&apos;t take new members now. Ask {invite.leadName}, or start your own team.</Note>;
    } else if (invite.memberCount >= invite.maxTeamSize) {
      body = <Note title="This team is full">It already has {invite.maxTeamSize} members.</Note>;
    } else if (reg !== "OPEN") {
      body = <Note title={reg === "CLOSED" ? "Registration has closed" : "Registration hasn't opened yet"}>Come back when registration is open.</Note>;
    } else {
      body = (
        <>
          <p className="text-sm text-muted-foreground">Add your details to join. You&apos;ll get your own QR pass once the team has paid.</p>
          <JoinForm email={session.user.email} defaultCode={invite.inviteCode} redirectTo="/dashboard" />
        </>
      );
    }
  }

  return (
    <div className="grid gap-6">
      {header}
      {body}
    </div>
  );
}

export default function JoinPage(props: PageProps<"/join/[code]">) {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none mx-auto flex w-full max-w-2xl flex-1 items-start px-4 py-10 sm:px-6 sm:py-16">
        <section className="card-premium hairline-top w-full p-6 sm:p-8">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
            <JoinContent params={props.params} />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
