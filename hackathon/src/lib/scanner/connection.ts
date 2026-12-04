/** A timeout does not cancel a server write: callers must treat that outcome as unconfirmed. */
export async function withScannerTimeout<T>(request: Promise<T>, milliseconds = 15_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Scanner server timed out")), milliseconds);
    })]);
  } finally { clearTimeout(timer); }
}
