"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallScanner() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(media.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const ready = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); };
    const done = () => { setInstalled(true); setPrompt(null); };
    update();
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    media.addEventListener("change", update);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
      media.removeEventListener("change", update);
    };
  }, []);
  if (installed) return null;
  return (
    <details className="rounded-xl border p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Install the scanner on this device</summary>
      <p className="mt-3">On iPhone, open this page in Safari, tap Share, then Add to Home Screen. On Android or desktop, use your browser’s Install app menu. Internet is required for every scan.</p>
      {prompt && <Button className="mt-3" onClick={async () => {
        try { await prompt.prompt(); await prompt.userChoice; } catch { /* Browser menu instructions remain available. */ } finally { setPrompt(null); }
      }}>Install scanner</Button>}
    </details>
  );
}
