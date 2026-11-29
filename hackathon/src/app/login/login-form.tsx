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
    <Card className="w-full max-w-md shadow-xl shadow-yrc-maroon/5">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 h-1.5 w-16 rounded-full bg-gradient-to-r from-yrc-crimson via-yrc-maroon to-yrc-gold" />
        <CardTitle className="text-2xl font-extrabold tracking-tight">Sign in to YRC Hackathon 2027</CardTitle>
        <CardDescription>Participants, mentors, judges and volunteers all sign in here.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {hasSocial && (
          <>
            <div className="grid gap-3">
              {providers.github && (
                <Button size="lg" className="h-11 font-semibold" disabled={pending} onClick={() => social("github")}>
                  Continue with GitHub
                </Button>
              )}
              {providers.google && (
                <Button size="lg" variant="outline" className="h-11 font-semibold" disabled={pending} onClick={() => social("google")}>
                  Continue with Google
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
              className="h-11"
            />
            <Button type="submit" size="lg" variant={hasSocial ? "secondary" : "default"} className="h-11 font-semibold" disabled={pending}>
              {pending ? "Sending…" : "Email me a sign-in code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="grid justify-items-center gap-4">
            <p className="text-center text-sm text-muted-foreground">
              Enter the 6-digit code sent to <span className="font-semibold text-foreground">{email}</span>
            </p>
            <InputOTP maxLength={6} value={otp} onChange={setOtp} onComplete={() => verifyCode()} autoFocus aria-label="Sign-in code">
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} className="size-11 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <Button type="submit" size="lg" className="h-11 w-full font-semibold" disabled={pending || otp.length !== 6}>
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
