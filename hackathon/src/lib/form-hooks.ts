"use client";

import { useEffect } from "react";

/** After a failed save, move keyboard focus to the first field marked invalid (runs once the errors have rendered). */
export function useFocusFirstError(errors: Record<string, string>) {
  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);
}

/** Ask before closing or reloading the tab while there are unsaved changes. */
export function useWarnBeforeLeaving(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ""; // older Safari still needs this to show the prompt
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
