/** Name of the PostgreSQL constraint a failed query violated, if any (unwraps Drizzle's error). */
export function violatedConstraint(e: unknown): string | null {
  const err = e as { constraint?: string; cause?: { constraint?: string } } | null;
  return err?.cause?.constraint ?? err?.constraint ?? null;
}
