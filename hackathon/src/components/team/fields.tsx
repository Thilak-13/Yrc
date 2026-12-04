"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { DIETARY_PREFS, TSHIRT_SIZES } from "@/lib/teams/validation";

export const selectClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function Field({
  id,
  label,
  error,
  children,
  hint,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export type PersonFields = {
  fullName: string;
  email: string;
  phone: string;
  institution: string;
  dietaryPref: (typeof DIETARY_PREFS)[number];
  tshirtSize: (typeof TSHIRT_SIZES)[number];
  githubUsername: string;
};

export const emptyPerson = (): PersonFields => ({
  fullName: "",
  email: "",
  phone: "",
  institution: "",
  dietaryPref: "VEG",
  tshirtSize: "M",
  githubUsername: "",
});

const DIET_LABEL = { VEG: "Vegetarian", NON_VEG: "Non-vegetarian", JAIN: "Jain" } as const;

/** The shared set of inputs for one person. `prefix` is both the DOM id prefix and the error-key prefix. */
export function PersonInputs({
  prefix,
  value,
  onChange,
  errors,
  emailLocked,
}: {
  prefix: string;
  value: PersonFields;
  onChange: (v: PersonFields) => void;
  errors: Record<string, string>;
  emailLocked?: boolean;
}) {
  const set = <K extends keyof PersonFields>(k: K, v: PersonFields[K]) => onChange({ ...value, [k]: v });
  const id = (k: string) => `${prefix.replace(/\./g, "-")}-${k}`;
  const err = (k: string) => errors[`${prefix}.${k}`];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={id("fullName")} label="Full name" error={err("fullName")}>
        <Input id={id("fullName")} value={value.fullName} onChange={(e) => set("fullName", e.target.value)} aria-invalid={!!err("fullName")} autoComplete="name" />
      </Field>
      <Field id={id("email")} label="Email" error={err("email")} hint={emailLocked ? "Your sign-in email" : "They sign in with this email to join"}>
        <Input
          id={id("email")}
          type="email"
          value={value.email}
          readOnly={emailLocked}
          className={emailLocked ? "bg-muted" : undefined}
          onChange={(e) => set("email", e.target.value)}
          aria-invalid={!!err("email")}
        />
      </Field>
      <Field id={id("phone")} label="Mobile number" error={err("phone")} hint="Optional · used only for event-day coordination">
        <Input id={id("phone")} type="tel" inputMode="tel" value={value.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!err("phone")} placeholder="98765 43210" />
      </Field>
      <Field id={id("institution")} label="College / organisation" error={err("institution")}>
        <Input id={id("institution")} value={value.institution} onChange={(e) => set("institution", e.target.value)} aria-invalid={!!err("institution")} />
      </Field>
      <Field id={id("dietaryPref")} label="Food preference" error={err("dietaryPref")}>
        <select id={id("dietaryPref")} className={selectClass} value={value.dietaryPref} onChange={(e) => set("dietaryPref", e.target.value as PersonFields["dietaryPref"])} aria-invalid={!!err("dietaryPref")}>
          {DIETARY_PREFS.map((d) => (
            <option key={d} value={d}>
              {DIET_LABEL[d]}
            </option>
          ))}
        </select>
      </Field>
      <Field id={id("tshirtSize")} label="T-shirt size" error={err("tshirtSize")}>
        <select id={id("tshirtSize")} className={selectClass} value={value.tshirtSize} onChange={(e) => set("tshirtSize", e.target.value as PersonFields["tshirtSize"])} aria-invalid={!!err("tshirtSize")}>
          {TSHIRT_SIZES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field id={id("githubUsername")} label="GitHub username" error={err("githubUsername")} hint="Optional" className="sm:col-span-2">
        <Input id={id("githubUsername")} value={value.githubUsername} onChange={(e) => set("githubUsername", e.target.value)} aria-invalid={!!err("githubUsername")} placeholder="octocat" />
      </Field>
    </div>
  );
}
