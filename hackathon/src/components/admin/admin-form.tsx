"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FormState = { ok: true; message?: string } | { ok: false; error: string } | null;
export type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;
/** Each reply is numbered, so the status shown always belongs to the latest submit. */
type Numbered = (Exclude<FormState, null> & { n: number }) | null;

/**
 * A plain form whose inputs are server-rendered children, submitted to a Server Action.
 * Submits via a transition rather than the form `action` prop, so React doesn't clear what the
 * admin typed when the server rejects it. `resetOnSuccess` clears "add new" forms after saving.
 */
export function AdminForm({
  action,
  children,
  submitLabel = "Save",
  className,
  resetOnSuccess = false,
  testId,
}: {
  action: FormAction;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  testId?: string;
}) {
  const [state, dispatch] = useActionState<Numbered, FormData>(async (prev, data) => {
    const result = await action(prev, data);
    return result ? { ...result, n: (prev?.n ?? 0) + 1 } : null;
  }, null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      data-testid={testId}
      data-responses={state?.n ?? 0}
      className={cn("grid gap-3", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending} className="font-semibold">
          {pending ? "Saving…" : submitLabel}
        </Button>
        {state && (
          <p role="status" data-testid="form-status" className={cn("text-xs font-medium", state.ok ? "text-emerald-700" : "text-destructive")}>
            {state.ok ? (state.message ?? "Saved.") : state.error}
          </p>
        )}
      </div>
    </form>
  );
}
