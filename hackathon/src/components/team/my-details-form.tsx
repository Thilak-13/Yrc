"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateMyDetails } from "@/app/dashboard/team/actions";
import { PersonInputs, type PersonFields } from "./fields";
import { useFocusFirstError } from "@/lib/form-hooks";

/** Lets any member correct their own details (food preference, T-shirt, phone…) without asking the lead. */
export function MyDetailsForm({ initial }: { initial: PersonFields }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [me, setMe] = useState<PersonFields>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useFocusFirstError(errors);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const { email: _email, ...details } = me;
    void _email;
    startTransition(async () => {
      const res = await updateMyDetails(details);
      if (!res.ok) {
        // Field errors come back keyed by field name; PersonInputs expects "me.<field>".
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [`me.${k}`, v])));
        toast.error(res.error);
        return;
      }
      toast.success("Your details are saved.");
      router.refresh();
    });
  }

  return (
    <details className="card-premium group p-5 sm:p-6" data-testid="my-details">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span>
          <span className="block text-base font-extrabold tracking-tight text-yrc-ink">My details</span>
          <span className="block text-xs text-muted-foreground">
            {initial.dietaryPref === "VEG" ? "Vegetarian" : initial.dietaryPref === "JAIN" ? "Jain" : "Non-vegetarian"} · T-shirt {initial.tshirtSize} ·{" "}
            {initial.institution}
          </span>
        </span>
        <span className="rounded-full border px-3 py-1 text-xs font-semibold text-muted-foreground group-open:hidden">Edit</span>
      </summary>
      <form onSubmit={save} className="mt-5 grid gap-4" noValidate>
        <PersonInputs prefix="me" value={me} onChange={setMe} errors={errors} emailLocked />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending} className="h-10 rounded-xl px-5 font-bold">
            {pending ? "Saving…" : "Save my details"}
          </Button>
          <p className="text-xs text-muted-foreground">Editable until registration closes.</p>
        </div>
      </form>
    </details>
  );
}
