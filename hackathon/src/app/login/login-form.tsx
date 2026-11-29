"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { emailOtp, signIn } from "@/lib/auth-client";

type Props = { providers: { github: boolean; google: boolean }; nextPath: string };

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function LoginForm({ providers, nextPath }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [pending, setPending] = useState(false);
  const hasSocial = providers.github || providers.google;

  async function social(provider: "github" | "google") {
    setPending(true);
    const { error } = await signIn.social({ provider, callbackURL: nextPath });
    if (error) {
      toast.error(error.message ?? "Could not start sign-in.");
      setPending(false);
    }
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const { error } = await emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    setPending(false);
    if (error) return toast.error(error.message ?? "Could not send the code.");
    toast.success(`We sent a 6-digit code to ${email}.`);
    setStep("otp");
  }

  async function verifyCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (otp.length !== 6) return;
    setPending(true);
    const { error } = await signIn.emailOtp({ email, otp });
    if (error) {
      setPending(false);
      setOtp("");
      return toast.error(error.message ?? "That code didn't work.");
    }
    toast.dismiss();
    router.replace(nextPath);
    router.refresh();
  }

  return (
    <Card className="w-full max-w-md rounded-3xl py-6 shadow-premium-lg ring-black/[0.06] sm:py-8">
      <CardHeader className="px-6 text-center sm:px-8">
        <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-gradient-to-r from-yrc-crimson via-yrc-maroon to-yrc-gold" />
        <CardTitle className="text-2xl font-extrabold tracking-tight text-yrc-ink">{step === "email" ? "Welcome" : "Check your email"}</CardTitle>
        <CardDescription>
          {step === "email" ? "Sign in or create your account — participants, volunteers, judges and organisers alike." : "We've sent you a 6-digit code."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 px-6 sm:px-8">
        {hasSocial && (
          <>
            <div className="grid gap-3">
              {providers.github && (
                <Button size="lg" className="h-12 gap-2 rounded-xl bg-[#1f2328] font-semibold text-white hover:bg-[#1f2328]/90" disabled={pending} onClick={() => social("github")}>
                  <GitHubMark /> Continue with GitHub
                </Button>
              )}
              {providers.google && (
                <Button size="lg" variant="outline" className="h-12 gap-2 rounded-xl font-semibold" disabled={pending} onClick={() => social("google")}>
                  <GoogleMark /> Continue with Google
                </Button>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />
              or use your email
              <Separator className="flex-1" />
            </div>
          </>
        )}

        {step === "email" ? (
          <form onSubmit={sendCode} className="grid gap-3">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@college.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-xl px-4 text-base"
            />
            <Button type="submit" size="lg" className="btn-maroon-premium h-12 rounded-xl text-base font-bold" disabled={pending}>
              {pending ? "Sending…" : "Email me a sign-in code"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">No passwords: we&apos;ll email you a one-time code.</p>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="grid justify-items-center gap-4">
            <p className="text-center text-sm text-muted-foreground">
              Enter the 6-digit code sent to <span className="font-semibold text-foreground">{email}</span>
            </p>
            <InputOTP maxLength={6} value={otp} onChange={setOtp} onComplete={() => verifyCode()} autoFocus aria-label="Sign-in code">
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} className="size-12 text-xl font-bold" />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <Button type="submit" size="lg" className="btn-maroon-premium h-12 w-full rounded-xl text-base font-bold" disabled={pending || otp.length !== 6}>
              {pending ? "Verifying…" : "Verify and continue"}
            </Button>
            <button
              type="button"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={() => {
                setStep("email");
                setOtp("");
              }}
            >
              Use a different email
            </button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
