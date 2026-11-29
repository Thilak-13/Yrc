import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminForm } from "@/components/admin/admin-form";
import { AdminSkeleton } from "@/components/page-skeleton";
import { selectClass } from "@/components/team/fields";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { USER_ROLES } from "@/db/schema/auth";
import { listPeople, roleCounts } from "@/lib/admin/people";
import { ROLE_LABELS } from "@/lib/roles";
import { setRoleAction } from "./actions";

export const metadata: Metadata = { title: "People & roles" };

const ROLE_HELP: Record<string, string> = {
  PARTICIPANT: "Registers a team and uses their own pass.",
  VOLUNTEER: "Can use the scanner for gate check-in and meals.",
  JUDGE: "Can score teams (judging arrives in Phase 5).",
  MENTOR: "Can view submissions to help teams (Phase 5).",
  ADMIN: "Full access: setup, people, money and exports.",
};

function RoleSelect({ name = "role", defaultValue, id }: { name?: string; defaultValue: string; id?: string }) {
  return (
    <select id={id} name={name} defaultValue={defaultValue} className={selectClass} aria-label="Role">
      {USER_ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </select>
  );
}

async function PeopleContent({ searchParams }: { searchParams: PageProps<"/admin/people">["searchParams"] }) {
  const q = String((await searchParams).q ?? "");
  const [people, counts] = await Promise.all([listPeople(q), roleCounts()]);

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Give someone a role</CardTitle>
          <CardDescription>
            Ask volunteers, judges and mentors to sign in once on this site first (they start as Participant), then set their role
            here. Promotions apply within a minute; anyone moved off a staff role is signed out straight away.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AdminForm action={setRoleAction} submitLabel="Set role" resetOnSuccess testId="grant-role-form" className="max-w-2xl">
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <div className="grid gap-1.5">
                <Label htmlFor="grant-email">Email</Label>
                <Input id="grant-email" name="email" type="email" required placeholder="volunteer@college.edu.in" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="grant-role">Role</Label>
                <RoleSelect id="grant-role" defaultValue="VOLUNTEER" />
              </div>
            </div>
          </AdminForm>
          <dl className="mt-6 grid gap-2 text-sm sm:grid-cols-5">
            {USER_ROLES.map((r) => (
              <div key={r} className="rounded-lg border px-3 py-2">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{ROLE_LABELS[r]}</dt>
                <dd className="text-lg font-extrabold" data-testid={`count-${r}`}>
                  {counts[r]}
                </dd>
                <dd className="text-[11px] text-muted-foreground">{ROLE_HELP[r]}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Everyone who has signed in</CardTitle>
          <form className="mt-2 flex max-w-md gap-2" method="get">
            <Input name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search people" />
          </form>
        </CardHeader>
        <CardContent>
          {people.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody matches that search.</p>
          ) : (
            <ul className="divide-y rounded-xl border" data-testid="people-list">
              {people.map((p) => (
                // Keyed by role too: after a change the row rebuilds, so its dropdown shows the saved role.
                <li key={`${p.id}-${p.role}`} className="grid gap-3 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center" data-testid="person-row" data-email={p.email}>
                  <div className="min-w-0 text-sm">
                    <span className="font-semibold">{p.name || "—"}</span>
                    {p.teamCode && <span className="ml-2 font-mono text-xs text-yrc-crimson">{p.teamCode}</span>}
                    <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                  </div>
                  <AdminForm action={setRoleAction} submitLabel="Save" className="grid-flow-col items-center sm:auto-cols-max">
                    <input type="hidden" name="email" value={p.email} />
                    <RoleSelect defaultValue={p.role} />
                  </AdminForm>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Reads the session and database at request time, so it streams in behind its own boundary.
export default function PeoplePage(props: PageProps<"/admin/people">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <PeopleContent searchParams={props.searchParams} />
    </Suspense>
  );
}
