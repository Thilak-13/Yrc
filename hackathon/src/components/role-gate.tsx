import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { SiteHeader } from "@/components/site-header";
import { requireRole } from "@/lib/auth-guard";
import type { UserRole } from "@/lib/roles";

type Props = { roles: UserRole[]; title: string; children: React.ReactNode };

async function Gate({ roles, title, children }: Props) {
  // Server-side authorisation: unauthenticated users go to /login, wrong roles to /dashboard.
  const session = await requireRole(roles);
  return (
    <AppShell session={session} title={title}>
      {children}
    </AppShell>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-6 h-32 animate-pulse rounded-xl bg-muted" />
      </main>
    </div>
  );
}

/** Protects a route segment. The session read streams in behind Suspense (Cache Components). */
export function RoleGate(props: Props) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Gate {...props} />
    </Suspense>
  );
}
