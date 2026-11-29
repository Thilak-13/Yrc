"use client";

import { useSyncExternalStore } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

/** The team's invite link with one-tap copy and WhatsApp share. Members who open it land on /join/CODE. */
export function InviteShare({ code, teamName }: { code: string; teamName: string }) {
  // The browser's own origin once mounted; the configured app URL on the server (same in production).
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => process.env.NEXT_PUBLIC_APP_URL ?? "");
  const link = `${origin}/join/${code}`;
  const message = `Join my team "${teamName}" for YRC Hackathon 2027: ${link}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Invite link copied");
    } catch {
      toast.info(`Copy this link: ${link}`);
    }
  }

  return (
    <div className="rounded-2xl border border-dashed border-yrc-gold/70 bg-yrc-gold/10 p-4" data-testid="invite-share">
      <p className="text-sm font-bold text-yrc-ink">Invite teammates</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Anyone with this link can join until the team pays. Teammates you listed by email have been sent it already.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-black/10" data-testid="invite-link">
          {link}
        </code>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={copy} className="h-9 gap-1.5 rounded-xl">
            <Copy className="size-3.5" aria-hidden /> Copy
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-xs font-bold text-white shadow-sm hover:brightness-95"
          >
            <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
          </a>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Or share the code: <span className="font-mono text-sm font-bold tracking-[0.25em] text-yrc-maroon" data-testid="invite-code">{code}</span>
      </p>
    </div>
  );
}
