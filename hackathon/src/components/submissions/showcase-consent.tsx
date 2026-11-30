"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { setShowcaseConsentAction } from "@/app/dashboard/submissions/actions";
import { cn } from "@/lib/utils";

/** The lead's choice to show the team's project on the public winners page (members see it read-only). */
export function ShowcaseConsent({ initial, isLeader, leadName }: { initial: boolean; isLeader: boolean; leadName: string }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      const res = await setShowcaseConsentAction(next);
      if (!res.ok) {
        setOn(!next);
        return void toast.error(res.error);
      }
      toast.success(next ? "Thanks! If you win, your project will be showcased." : "Your project will stay off the winners page.");
      router.refresh();
    });
  }

  return (
    <section className="card-premium flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between" data-testid="showcase-consent">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-yrc-gold/30 text-yrc-maroon">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div>
          <h3 className="font-extrabold text-yrc-ink">Winners showcase</h3>
          <p className="text-sm text-muted-foreground">
            If your team wins an award, may we show your members&apos; names and your project&apos;s code and demo links on the public winners page? Your team name and award are shown either way.
          </p>
          {!isLeader && <p className="mt-1 text-xs font-semibold text-muted-foreground">{leadName} decides this for the team.</p>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Show our project on the winners page"
        disabled={!isLeader || pending}
        onClick={toggle}
        className={cn(
          "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yrc-crimson disabled:cursor-not-allowed",
          on ? "bg-gradient-to-r from-yrc-crimson to-yrc-maroon" : "bg-muted ring-1 ring-black/10",
          !isLeader && "opacity-70",
        )}
      >
        <span className={cn("inline-block size-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none", on ? "translate-x-7" : "translate-x-1")} />
      </button>
    </section>
  );
}
