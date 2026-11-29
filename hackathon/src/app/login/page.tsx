import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { LoginForm } from "./login-form";
import { enabledSocialProviders } from "@/lib/auth";
import { getServerSession } from "@/lib/auth-guard";

export const metadata: Metadata = { title: "Sign in" };

function safeNext(next: string | string[] | undefined) {
  const value = Array.isArray(next) ? next[0] : next;
  // Only same-site relative paths, to prevent open redirects.
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/onboarding";
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const nextPath = safeNext((await searchParams).next);
  if (await getServerSession()) redirect(nextPath);
  return <LoginForm providers={enabledSocialProviders()} nextPath={nextPath} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-xl bg-muted" />}>
          <LoginContent searchParams={props.searchParams} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
