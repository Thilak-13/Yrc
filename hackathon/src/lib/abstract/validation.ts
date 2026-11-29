import { z } from "zod";

export const ABSTRACT_MIN = 300;
export const ABSTRACT_MAX = 3000;

const normalise = (s: string) => s.replace(/\r\n?/g, "\n").trim();

/** A draft may be saved at any length up to the maximum, so teams can work in progress. */
export const abstractDraftSchema = z
  .string()
  .transform(normalise)
  .pipe(z.string().max(ABSTRACT_MAX, `Keep the abstract under ${ABSTRACT_MAX} characters`));

/** A submitted (locked) abstract must be complete. */
export const abstractFinalSchema = z
  .string()
  .transform(normalise)
  .pipe(
    z
      .string()
      .min(ABSTRACT_MIN, `The abstract needs at least ${ABSTRACT_MIN} characters`)
      .max(ABSTRACT_MAX, `Keep the abstract under ${ABSTRACT_MAX} characters`),
  );

/** Character count as the user sees it (after trimming). */
export const abstractLength = (text: string) => normalise(text).length;
