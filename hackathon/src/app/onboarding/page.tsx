import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth-guard";
import { homeForRole, normaliseRole } from "@/lib/roles";

// Routes signed-in users by role. Participants will also be routed by registration state in Phase 3.
async function RouteByRole(): Promise<null> {
  const session = await requireAuth();
  redirect(homeForRole(normaliseRole(session.user.role)));
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-sm text-muted-foreground">Taking you to your dashboard…</p>}>
      <RouteByRole />
    </Suspense>
  );
}
