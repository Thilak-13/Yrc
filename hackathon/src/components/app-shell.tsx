import { ShellNav, ShellTitle } from "@/components/shell-nav";
import { SiteHeader } from "@/components/site-header";
import { SignOutButton } from "@/components/sign-out-button";
import { Badge } from "@/components/ui/badge";
import type { Session } from "@/lib/auth";
import { ROLE_LABELS, normaliseRole, type UserRole } from "@/lib/roles";

const EVERYONE: UserRole[] = ["PARTICIPANT", "MENTOR", "JUDGE", "VOLUNTEER", "ADMIN"];

const NAV: { href: string; label: string; roles: UserRole[] }[] = [
  { href: "/dashboard", label: "My team", roles: EVERYONE },
  { href: "/dashboard/problems", label: "Problem statements", roles: EVERYONE },
  { href: "/dashboard/abstract", label: "Idea abstract", roles: EVERYONE },
  { href: "/dashboard/pass", label: "My pass", roles: EVERYONE },
  { href: "/judge", label: "Judging", roles: ["JUDGE", "MENTOR", "ADMIN"] },
  { href: "/scanner", label: "Scanner", roles: ["VOLUNTEER", "ADMIN"] },
  { href: "/admin", label: "Admin", roles: ["ADMIN"] },
  { href: "/admin/setup", label: "Event setup", roles: ["ADMIN"] },
  { href: "/admin/people", label: "People", roles: ["ADMIN"] },
];

export function AppShell({ session, title, children }: { session: Session; title: string; children: React.ReactNode }) {
  const role = normaliseRole(session.user.role);
  const links = NAV.filter((n) => n.roles.includes(role));
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <span className="hidden text-sm font-medium sm:inline">{session.user.name || session.user.email}</span>
        {/* Hidden on phones so the event name in the header isn't cut off. */}
        <span className="hidden sm:inline-flex">
          <Badge variant="secondary" data-testid="role-badge">
            {ROLE_LABELS[role]}
          </Badge>
        </span>
        <SignOutButton />
      </SiteHeader>
      {links.length > 1 && <ShellNav links={links.map(({ href, label }) => ({ href, label }))} />}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <ShellTitle fallback={title} />
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
