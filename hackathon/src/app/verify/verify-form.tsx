"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Type the code printed on a certificate (spaces and lowercase are fine). */
export function VerifyForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        const clean = code.trim().toUpperCase().replace(/\s+/g, "");
        if (clean) router.push(`/verify/${encodeURIComponent(clean)}`);
      }}
    >
      <label htmlFor="cert-code" className="sr-only">
        Certificate code
      </label>
      <Input id="cert-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="YRC27-XXXX-XXXX" className="h-12 bg-white font-mono text-base uppercase tracking-wider" autoComplete="off" />
      <Button type="submit" size="lg" className="h-12 rounded-xl px-6 font-bold">
        Verify
      </Button>
    </form>
  );
}
