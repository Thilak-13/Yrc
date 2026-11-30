import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Verify a certificate", description: "Check that a YRC Hackathon 2027 certificate is genuine." };

export default function VerifyIndexPage() {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 items-start px-4 py-10 sm:px-6 sm:py-16">
        <section className="card-premium hairline-top grid w-full gap-5 p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-yrc-crimson to-yrc-maroon text-white">
              <ShieldCheck className="size-6" aria-hidden />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-yrc-ink">Verify a certificate</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Every YRC Hackathon 2027 certificate carries a code like <span className="font-mono font-bold">YRC27-K7Q2-M9XA</span> and a QR code. Enter the code to see who it was issued to.
              </p>
            </div>
          </div>
          <VerifyForm />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
