import Image from "next/image";
import Link from "next/link";
import { YRC_SITE_URL } from "@/lib/site";

export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <Image src="/yrc-logo.png" alt="YRC EEC logo" width={36} height={36} className="rounded-lg" priority />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-extrabold tracking-tight text-yrc-maroon">YRC Hackathon 2027</span>
            <span className="block truncate text-[11px] font-medium text-muted-foreground">Hosted by Youth Red Cross, EEC</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 bg-yrc-ink text-sm text-white/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          A flagship event of the{" "}
          <a href={YRC_SITE_URL} className="font-semibold text-yrc-gold hover:underline">
            Youth Red Cross, Easwari Engineering College
          </a>
          .
        </p>
        <a href={YRC_SITE_URL} className="font-semibold text-white hover:text-yrc-gold">
          ← Back to the YRC website
        </a>
      </div>
    </footer>
  );
}
