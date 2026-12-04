import { ShellNav, ShellTitle } from "@/components/shell-nav";
import { SiteHeader } from "@/components/site-header";
import { SignOutButton } from "@/components/sign-out-button";
import { Badge } from "@/components/ui/badge";
import type { Session } from "@/lib/auth";
import { ROLE_LABELS, normaliseRole, type UserRole } from "@/lib/roles";

const EVERYONE: UserRole[] = ["PARTICIPANT", "MENTOR", "JUDGE", "VOLUNTEER", "ADMIN"];

// Judges, mentors and volunteers don't compete, so the team pages stay out of their menu;
// organisers keep "My team" to see the participant journey.
// `short` labels are used on phones, so a participant's five tabs fit on one screen.
const NAV: { href: string; label: string; short?: string; roles: UserRole[] }[] = [
  { href: "/dashboard", label: "My team", short: "Team", roles: ["PARTICIPANT", "ADMIN"] },
  { href: "/dashboard/problems", label: "Problem statements", short: "Problems", roles: EVERYONE },
  { href: "/dashboard/abstract", label: "Idea abstract", short: "Abstract", roles: ["PARTICIPANT"] },
  { href: "/dashboard/submissions", label: "Submissions", short: "Submit", roles: ["PARTICIPANT"] },
  { href: "/dashboard/pass", label: "My pass", short: "Pass", roles: ["PARTICIPANT"] },
  { href: "/judge", label: "Judging", roles: ["JUDGE", "MENTOR", "ADMIN"] },
  { href: "/scanner", label: "Scanner", roles: ["VOLUNTEER", "ADMIN"] },
  { href: "/admin", label: "Admin", roles: ["ADMIN"] },
  { href: "/admin/judging", label: "Shortlist", roles: ["ADMIN"] },
  { href: "/admin/results", label: "Results", roles: ["ADMIN"] },
  { href: "/admin/finale", label: "Finale", roles: ["ADMIN"] },
  { href: "/admin/setup", label: "Event setup", short: "Setup", roles: ["ADMIN"] },
  { href: "/admin/people", label: "People", roles: ["ADMIN"] },
];

function initials(nameOrEmail: string) {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0] : nameOrEmail;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function AppShell({ session, title, children }: { session: Session; title: string; children: React.ReactNode }) {
  const role = normaliseRole(session.user.role);
  const links = NAV.filter((n) => n.roles.includes(role));
  const who = session.user.name || session.user.email;
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader>
        <span className="hidden items-center gap-2 sm:flex">
          <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-[11px] font-bold text-white shadow-sm" aria-hidden>
            {initials(who)}
          </span>
          <span className="max-w-[14rem] truncate text-sm font-medium">{who}</span>
        </span>
        {/* Hidden on phones so the event name in the header isn't cut off. */}
        <span className="hidden sm:inline-flex">
          <Badge variant="secondary" data-testid="role-badge">
            {ROLE_LABELS[role]}
          </Badge>
        </span>
        <SignOutButton />
      </SiteHeader>
      {links.length > 1 && <ShellNav links={links.map(({ href, label, short }) => ({ href, label, short }))} />}
      <main id="main" tabIndex={-1} className="outline-none mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <ShellTitle fallback={title} />
        <div className="mt-6">{children}</div>
      </main>
      <footer className="border-t border-black/[0.06] py-5 text-center text-xs text-muted-foreground">
        YRC Hackathon 2027 · Need help? Write to{" "}
        <a href="mailto:yrc@eec.srmrmp.edu.in" className="font-semibold text-yrc-maroon hover:underline">
          yrc@eec.srmrmp.edu.in
        </a>
      </footer>
    </div>
  );
}
