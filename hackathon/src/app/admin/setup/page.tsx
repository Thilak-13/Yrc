import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminForm } from "@/components/admin/admin-form";
import { AdminSkeleton } from "@/components/page-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSetupData } from "@/lib/admin/setup";
import { toISTInput } from "@/lib/event-format";
import { saveAddonAction, saveEventAction, saveProblemAction, saveRoundAction, saveTrackAction } from "./actions";

export const metadata: Metadata = { title: "Event setup" };

type Data = Awaited<ReturnType<typeof getSetupData>>;

const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** Label + control. Server-rendered; values are posted as FormData. */
function F({ id, label, hint, className, children }: { id: string; label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`grid content-start gap-1 ${className ?? ""}`}>
      <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Text({ id, name, defaultValue, required, placeholder }: { id: string; name: string; defaultValue?: string | null; required?: boolean; placeholder?: string }) {
  return <input id={id} name={name} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} className={inputClass} />;
}
function Num({ id, name, defaultValue, step = "1", min = "0", placeholder }: { id: string; name: string; defaultValue?: number | null; step?: string; min?: string; placeholder?: string }) {
  return <input id={id} name={name} type="number" inputMode="decimal" step={step} min={min} defaultValue={defaultValue ?? ""} placeholder={placeholder} className={inputClass} />;
}
function When({ id, name, value }: { id: string; name: string; value: Date }) {
  return <input id={id} name={name} type="datetime-local" required defaultValue={toISTInput(value)} className={inputClass} />;
}
function Pick({ id, name, value, options }: { id: string; name: string; value?: string | null; options: [string, string][] }) {
  return (
    <select id={id} name={name} defaultValue={value ?? ""} className={inputClass}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
function Check({ id, name, defaultChecked, label }: { id: string; name: string; defaultChecked: boolean; label: string }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
      <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} className="size-4 accent-yrc-maroon" />
      {label}
    </label>
  );
}

const PRICING: [string, string][] = [
  ["PER_TEAM", "Per team"],
  ["PER_MEMBER", "Per member"],
];
const CATEGORY: [string, string][] = [
  ["FOOD", "Meals"],
  ["BOARDING", "Stay"],
  ["MERCH", "Merch"],
  ["HARDWARE", "Hardware"],
];
const SCOPE: [string, string][] = [
  ["PER_MEMBER", "Each person"],
  ["PER_TEAM", "Whole team"],
];
const SCANNED_AS: [string, string][] = [
  ["", "Not scanned (team items)"],
  ["BREAKFAST", "Breakfast"],
  ["LUNCH", "Lunch"],
  ["DINNER", "Dinner"],
  ["MIDNIGHT_SNACK", "Midnight snacks"],
  ["BOARDING", "Rest area"],
  ["MERCH", "T-shirt"],
];
const rupees = (paise: number) => paise / 100;

function EventForm({ s }: { s: NonNullable<Data["settings"]> }) {
  return (
    <AdminForm action={saveEventAction} submitLabel="Save event details" testId="event-form">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <F id="ev-name" label="Event name">
          <Text id="ev-name" name="name" defaultValue={s.name} required />
        </F>
        <F id="ev-venue" label="Venue">
          <Text id="ev-venue" name="venue" defaultValue={s.venue} required />
        </F>
        <F id="ev-tagline" label="Tagline">
          <Text id="ev-tagline" name="tagline" defaultValue={s.tagline} />
        </F>
        <F id="ev-ro" label="Registration opens (IST)">
          <When id="ev-ro" name="registrationOpensAt" value={s.registrationOpensAt} />
        </F>
        <F id="ev-rc" label="Registration closes (IST)">
          <When id="ev-rc" name="registrationClosesAt" value={s.registrationClosesAt} />
        </F>
        <span className="hidden lg:block" />
        <F id="ev-s" label="Hacking starts (IST)">
          <When id="ev-s" name="startsAt" value={s.startsAt} />
        </F>
        <F id="ev-e" label="Hacking ends (IST)" hint="Participant profiles and uploaded files are permanently removed 30 days after this date. Payment totals and anonymised results remain.">
          <When id="ev-e" name="endsAt" value={s.endsAt} />
        </F>
      </div>
    </AdminForm>
  );
}

function TrackFields({ t, p }: { t?: Data["tracks"][number]; p: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <F id={`${p}-name`} label="Track name" className="sm:col-span-2">
        <Text id={`${p}-name`} name="name" defaultValue={t?.name} required />
      </F>
      <F id={`${p}-mode`} label="Fee charged">
        <Pick id={`${p}-mode`} name="pricingMode" value={t?.pricingMode ?? "PER_TEAM"} options={PRICING} />
      </F>
      <F id={`${p}-price`} label="Fee (₹, before GST)">
        <Num id={`${p}-price`} name="basePricePaise" step="0.01" defaultValue={t ? rupees(t.basePricePaise) : null} />
      </F>
      <F id={`${p}-gst`} label="GST %" hint="0 if the event doesn't charge GST">
        <Num id={`${p}-gst`} name="gstPercent" defaultValue={t?.gstPercent ?? 0} />
      </F>
      <F id={`${p}-min`} label="Min team size">
        <Num id={`${p}-min`} name="minTeamSize" min="1" defaultValue={t?.minTeamSize ?? 1} />
      </F>
      <F id={`${p}-max`} label="Max team size">
        <Num id={`${p}-max`} name="maxTeamSize" min="1" defaultValue={t?.maxTeamSize ?? 4} />
      </F>
      <Check id={`${p}-active`} name="isActive" defaultChecked={t?.isActive ?? true} label="Open for registration" />
      <F id={`${p}-desc`} label="Description" className="sm:col-span-2 lg:col-span-4">
        <textarea id={`${p}-desc`} name="description" defaultValue={t?.description ?? ""} rows={2} className={`${inputClass} h-auto py-2`} />
      </F>
    </div>
  );
}

function AddonFields({ a, p }: { a?: Data["addons"][number]; p: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="id" value={a?.id ?? ""} />
      <F id={`${p}-name`} label="Name" className="sm:col-span-2">
        <Text id={`${p}-name`} name="name" defaultValue={a?.name} required />
      </F>
      <F id={`${p}-price`} label="Price (₹)">
        <Num id={`${p}-price`} name="pricePaise" step="0.01" defaultValue={a ? rupees(a.pricePaise) : null} />
      </F>
      <F id={`${p}-stock`} label="Stock left" hint="Blank = unlimited">
        <Num id={`${p}-stock`} name="stockRemaining" defaultValue={a?.stockRemaining ?? null} placeholder="Unlimited" />
      </F>
      <F id={`${p}-cat`} label="Category">
        <Pick id={`${p}-cat`} name="category" value={a?.category ?? "FOOD"} options={CATEGORY} />
      </F>
      <F id={`${p}-scope`} label="For">
        <Pick id={`${p}-scope`} name="scope" value={a?.scope ?? "PER_MEMBER"} options={SCOPE} />
      </F>
      <F id={`${p}-scan`} label="Scanned as">
        <Pick id={`${p}-scan`} name="entitlementType" value={a?.entitlementType ?? ""} options={SCANNED_AS} />
      </F>
      <F id={`${p}-max`} label="Max per team/person">
        <Num id={`${p}-max`} name="maxQuantity" min="1" defaultValue={a?.maxQuantity ?? 1} />
      </F>
      <Check id={`${p}-active`} name="isActive" defaultChecked={a?.isActive ?? true} label="On sale" />
    </div>
  );
}

function ProblemFields({ pr, p, trackOptions }: { pr?: Data["problems"][number]; p: string; trackOptions: [string, string][] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="id" value={pr?.id ?? ""} />
      <F id={`${p}-code`} label="Code">
        <Text id={`${p}-code`} name="code" defaultValue={pr?.code} required placeholder="HHT-04" />
      </F>
      <F id={`${p}-title`} label="Title" className="sm:col-span-1 lg:col-span-3">
        <Text id={`${p}-title`} name="title" defaultValue={pr?.title} required />
      </F>
      <F id={`${p}-track`} label="Track">
        <Pick id={`${p}-track`} name="trackId" value={pr?.trackId ?? trackOptions[0]?.[0]} options={trackOptions} />
      </F>
      <F id={`${p}-domain`} label="Domain">
        <Text id={`${p}-domain`} name="domain" defaultValue={pr?.domain} required />
      </F>
      <F id={`${p}-diff`} label="Difficulty">
        <Text id={`${p}-diff`} name="difficulty" defaultValue={pr?.difficulty} />
      </F>
      <F id={`${p}-sponsor`} label="Sponsor">
        <Text id={`${p}-sponsor`} name="sponsor" defaultValue={pr?.sponsor} />
      </F>
      <F id={`${p}-max`} label="Team limit" hint={pr ? `${pr.lockedCount} chosen so far · blank = no limit` : "Blank = no limit"}>
        <Num id={`${p}-max`} name="maxTeams" min="1" defaultValue={pr?.maxTeams ?? null} placeholder="No limit" />
      </F>
      <Check id={`${p}-active`} name="isActive" defaultChecked={pr?.isActive ?? true} label="Visible to teams" />
      <F id={`${p}-desc`} label="Brief (plain text, shown to teams)" className="sm:col-span-2 lg:col-span-4">
        <textarea id={`${p}-desc`} name="descriptionMarkdown" defaultValue={pr?.descriptionMarkdown ?? ""} rows={3} className={`${inputClass} h-auto py-2`} />
      </F>
    </div>
  );
}

async function SetupContent() {
  const data = await getSetupData();
  const trackOptions: [string, string][] = data.tracks.map((t) => [t.id, t.name]);
  const trackName = new Map(data.tracks.map((t) => [t.id, t.name]));

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        Changes apply straight away: prices on new checkouts, dates and tracks on the public page. Teams that have already paid keep the
        prices they paid. All times are Indian Standard Time.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Event details</CardTitle>
          <CardDescription>Dates drive the countdown, the public schedule and when registration opens and closes.</CardDescription>
        </CardHeader>
        <CardContent>{data.settings && <EventForm s={data.settings} />}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tracks &amp; fees</CardTitle>
          <CardDescription>Turn a track off instead of deleting it; teams already registered on it keep their place.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {data.tracks.map((t) => (
            <div key={t.id} className="rounded-xl border p-4">
              <AdminForm action={saveTrackAction} submitLabel="Save track" testId={`track-form-${t.slug}`}>
                <TrackFields t={t} p={`tr-${t.id}`} />
              </AdminForm>
            </div>
          ))}
          <details className="rounded-xl border border-dashed p-4">
            <summary className="cursor-pointer text-sm font-bold text-yrc-maroon">+ Add a track</summary>
            <div className="mt-4">
              <AdminForm action={saveTrackAction} submitLabel="Create track" resetOnSuccess testId="new-track-form">
                <TrackFields p="tr-new" />
              </AdminForm>
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add-ons</CardTitle>
          <CardDescription>
            &quot;Scanned as&quot; is what volunteers redeem at the counter. Each person can hold one pass of each type, so two add-ons
            on sale can&apos;t share a type.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {data.addons.map((a) => (
            <div key={a.id} className="rounded-xl border p-4">
              <AdminForm action={saveAddonAction} submitLabel="Save add-on" testId={`addon-form-${a.slug}`}>
                <AddonFields a={a} p={`ad-${a.id}`} />
              </AdminForm>
            </div>
          ))}
          <details className="rounded-xl border border-dashed p-4">
            <summary className="cursor-pointer text-sm font-bold text-yrc-maroon">+ Add an add-on</summary>
            <div className="mt-4">
              <AdminForm action={saveAddonAction} submitLabel="Create add-on" resetOnSuccess testId="new-addon-form">
                <AddonFields p="ad-new" />
              </AdminForm>
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Problem statements</CardTitle>
          <CardDescription>The team limit can&apos;t go below the number of teams that have already chosen a problem.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {data.problems.map((pr) => (
            <details key={pr.id} className="rounded-xl border p-4" data-testid={`problem-${pr.code}`}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <span className="font-mono font-bold text-yrc-crimson">{pr.code}</span>
                <span className="font-semibold">{pr.title}</span>
                <span className="text-xs text-muted-foreground">
                  {trackName.get(pr.trackId)} · {pr.lockedCount}/{pr.maxTeams ?? "∞"} chosen
                </span>
                {!pr.isActive && <Badge variant="secondary">Hidden</Badge>}
              </summary>
              <div className="mt-4">
                <AdminForm action={saveProblemAction} submitLabel="Save problem statement" testId={`problem-form-${pr.code}`}>
                  <ProblemFields pr={pr} p={`ps-${pr.id}`} trackOptions={trackOptions} />
                </AdminForm>
              </div>
            </details>
          ))}
          <details className="rounded-xl border border-dashed p-4">
            <summary className="cursor-pointer text-sm font-bold text-yrc-maroon">+ Add a problem statement</summary>
            <div className="mt-4">
              <AdminForm action={saveProblemAction} submitLabel="Create problem statement" resetOnSuccess testId="new-problem-form">
                <ProblemFields p="ps-new" trackOptions={trackOptions} />
              </AdminForm>
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rounds</CardTitle>
          <CardDescription>
            Round 1 closing is the deadline for choosing a problem and submitting the idea abstract. Rubrics are used by judging (Phase 5).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {data.tracks.map((t) => (
            <details key={t.id} className="rounded-xl border p-4">
              <summary className="cursor-pointer text-sm font-bold">{t.name}</summary>
              <div className="mt-4 grid gap-4">
                {data.rounds
                  .filter((r) => r.trackId === t.id)
                  .map((r) => (
                    <div key={r.id} className="rounded-lg bg-muted/50 p-3">
                      <AdminForm action={saveRoundAction} submitLabel="Save round" testId={`round-form-${t.slug}-${r.orderIndex}`}>
                        <input type="hidden" name="id" value={r.id} />
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <F id={`rd-${r.id}-name`} label={`Round ${r.orderIndex} name`} className="sm:col-span-2">
                            <Text id={`rd-${r.id}-name`} name="name" defaultValue={r.name} required />
                          </F>
                          <F id={`rd-${r.id}-o`} label="Opens (IST)">
                            <When id={`rd-${r.id}-o`} name="opensAt" value={r.opensAt} />
                          </F>
                          <F id={`rd-${r.id}-c`} label="Closes (IST)">
                            <When id={`rd-${r.id}-c`} name="closesAt" value={r.closesAt} />
                          </F>
                          <Check id={`rd-${r.id}-b`} name="isBlindJudging" defaultChecked={r.isBlindJudging} label="Blind judging" />
                          <F id={`rd-${r.id}-r`} label="Rubric (JSON)" className="sm:col-span-2 lg:col-span-4">
                            <textarea
                              id={`rd-${r.id}-r`}
                              name="rubricJson"
                              defaultValue={JSON.stringify(r.rubricJson, null, 2)}
                              rows={5}
                              spellCheck={false}
                              className={`${inputClass} h-auto py-2 font-mono text-xs`}
                            />
                          </F>
                        </div>
                      </AdminForm>
                    </div>
                  ))}
              </div>
            </details>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// Reads the database at request time, so it streams in behind its own boundary.
export default function SetupPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <SetupContent />
    </Suspense>
  );
}
