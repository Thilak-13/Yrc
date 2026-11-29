import Link from "next/link";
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
];

export function AppShell({ session, title, children }: { session: Session; title: string; children: React.ReactNode }) {
  const role = normaliseRole(session.user.role);
  const links = NAV.filter((n) => n.roles.includes(role));
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <span className="hidden text-sm font-medium sm:inline">{session.user.name || session.user.email}</span>
        <Badge variant="secondary" data-testid="role-badge">
          {ROLE_LABELS[role]}
        </Badge>
        <SignOutButton />
      </SiteHeader>
      {links.length > 1 && (
        <nav className="border-b border-border/70 bg-card">
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="px-3 py-3 text-sm font-semibold text-muted-foreground hover:text-yrc-maroon">
                {l.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-yrc-maroon sm:text-3xl">{title}</h1>
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
