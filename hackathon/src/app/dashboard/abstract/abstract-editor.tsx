"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ABSTRACT_MAX, ABSTRACT_MIN, abstractLength } from "@/lib/abstract/validation";
import { AbstractView } from "@/lib/abstract/render";
import { cn } from "@/lib/utils";
import { lockAbstractAction, saveAbstractAction } from "./actions";
import { useWarnBeforeLeaving } from "@/lib/form-hooks";

export function AbstractEditor({ initialText, hasProblem }: { initialText: string; hasProblem: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(initialText);
  const [saved, setSaved] = useState(initialText);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [confirming, setConfirming] = useState(false);

  const len = abstractLength(text);
  const dirty = text !== saved;
  useWarnBeforeLeaving(dirty);
  const tooLong = len > ABSTRACT_MAX;
  const complete = len >= ABSTRACT_MIN && !tooLong;
  const canLock = hasProblem && complete && !dirty;

  function save() {
    startTransition(async () => {
      const res = await saveAbstractAction(text);
      if (!res.ok) return void toast.error(res.error);
      setSaved(text);
      toast.success("Draft saved.");
      router.refresh();
    });
  }

  function lock() {
    startTransition(async () => {
      const res = await lockAbstractAction();
      setConfirming(false);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Abstract submitted for Round 1.");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Editor mode">
          {(["write", "preview"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "rounded-md px-3 py-1.5 font-semibold capitalize transition",
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <p
          className={cn("text-xs font-semibold tabular-nums", tooLong ? "text-destructive" : complete ? "text-emerald-700" : "text-muted-foreground")}
          data-testid="abstract-count"
          aria-live="polite"
        >
          {len.toLocaleString("en-IN")} / {ABSTRACT_MAX.toLocaleString("en-IN")} characters
          {len < ABSTRACT_MIN && ` · ${ABSTRACT_MIN - len} more needed`}
        </p>
      </div>

      {tab === "write" ? (
        <textarea
          id="abstract-text"
          aria-label="Idea abstract"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={16}
          maxLength={ABSTRACT_MAX + 500}
          placeholder={
            "What problem are you solving, for whom, and how?\n\nFormatting: **bold**, *italic*, and lists that start with \"- \".\n\n- The problem\n- Your solution\n- Why it matters"
          }
          className="min-h-80 w-full rounded-xl border border-input bg-background px-4 py-3 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      ) : (
        <div className="min-h-80 rounded-xl border bg-card px-5 py-2 text-sm" data-testid="abstract-preview">
          {text.trim() ? <AbstractView text={text} /> : <p className="my-3 text-muted-foreground">Nothing to preview yet.</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="lg" className="h-11" disabled={pending || !dirty || tooLong} onClick={save}>
          {pending && !confirming ? "Saving…" : dirty ? "Save draft" : "Draft saved"}
        </Button>
        {!confirming ? (
          <Button type="button" size="lg" className="h-11 font-bold" disabled={pending || !canLock} onClick={() => setConfirming(true)}>
            Lock &amp; submit
          </Button>
        ) : null}
        {!canLock && (
          <p className="text-xs text-muted-foreground">
            {!hasProblem
              ? "Lock a problem statement first."
              : dirty
                ? "Save your changes before submitting."
                : !complete
                  ? `Submitting needs ${ABSTRACT_MIN}–${ABSTRACT_MAX.toLocaleString("en-IN")} characters.`
                  : null}
          </p>
        )}
      </div>

      {confirming && (
        <div role="alertdialog" aria-labelledby="lock-title" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <p id="lock-title" className="font-bold">
            Submit this abstract for Round 1?
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            This can&apos;t be undone. Once submitted, nobody on your team can edit the abstract.
          </p>
          <div className="mt-3 flex gap-3">
            <Button type="button" variant="destructive" disabled={pending} onClick={lock}>
              {pending ? "Submitting…" : "Yes, lock & submit"}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
