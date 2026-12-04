"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Fallback when the camera can't read a pass: paste or type the code shown under the QR. */
export function ManualEntry({ onSubmit, disabled }: { onSubmit: (token: string) => void; disabled: boolean }) {
  const [value, setValue] = useState("");
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const token = value.trim();
        if (!token) return;
        onSubmit(token);
        setValue("");
      }}
    >
      <Label htmlFor="manual-token">Camera not working? Enter the pass code</Label>
      <div className="flex gap-2">
        <Input
          id="manual-token"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="YRC27-001-4071A2FB or YRC1.…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-12 min-w-0 flex-1 font-mono text-base"
        />
        <Button type="submit" size="lg" className="h-12 shrink-0 px-5 font-bold" disabled={disabled || !value.trim()}>
          Check
        </Button>
      </div>
    </form>
  );
}
