"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { joinTeam } from "@/app/dashboard/team/actions";
import { Field, PersonInputs, emptyPerson, type PersonFields } from "./fields";
import { useFocusFirstError } from "@/lib/form-hooks";

/** `defaultCode` pre-fills the code (from an invite link); `redirectTo` is where to go once joined. */
export function JoinForm({ email, defaultCode = "", redirectTo }: { email: string; defaultCode?: string; redirectTo?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState(defaultCode);
  const [me, setMe] = useState<PersonFields>({ ...emptyPerson(), email });
  const [errors, setErrors] = useState<Record<string, string>>({});
  useFocusFirstError(errors);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const { email: _email, ...member } = me;
    void _email;
    startTransition(async () => {
      const res = await joinTeam({ inviteCode: code, member });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      toast.success("You've joined the team!");
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field id="invite-code" label="Invite code" error={errors.inviteCode} hint="Ask your team lead for the 8-character code">
        <Input
          id="invite-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={8}
          className="font-mono tracking-[0.3em] uppercase"
          placeholder="ABCD2345"
          aria-invalid={!!errors.inviteCode}
        />
      </Field>
      <PersonInputs prefix="member" value={me} onChange={setMe} errors={errors} emailLocked />
      <Button type="submit" disabled={pending} className="h-11 font-bold">
        {pending ? "Joining…" : "Join team"}
      </Button>
    </form>
  );
}
