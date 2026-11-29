/** Audible + haptic feedback for scan results. Tones are synthesised with WebAudio (no audio files). */

let ctx: AudioContext | null = null;

/** Create/resume the AudioContext. Call from a user gesture (tap) so browsers allow sound later. */
export function primeAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    // Audio is a nicety; never break scanning over it.
  }
}

function tone(freq: number, startOffset: number, duration: number, type: OscillatorType) {
  if (!ctx) return;
  const t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export type FeedbackKind = "success" | "warning" | "error";

export function feedback(kind: FeedbackKind) {
  try {
    primeAudio();
    if (kind === "success") {
      tone(660, 0, 0.09, "sine");
      tone(990, 0.1, 0.14, "sine");
    } else if (kind === "warning") {
      tone(440, 0, 0.16, "triangle");
      tone(440, 0.22, 0.16, "triangle");
    } else {
      tone(200, 0, 0.42, "square");
    }
  } catch {
    /* ignore */
  }
  try {
    navigator.vibrate?.(kind === "success" ? 80 : kind === "warning" ? [120, 80, 120] : [250, 100, 250]);
  } catch {
    /* ignore */
  }
}
