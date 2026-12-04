"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Button } from "@/components/ui/button";

type CameraState = "idle" | "starting" | "running" | "denied" | "no-camera" | "unsupported" | "error";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
};

const DECODE_INTERVAL_MS = 110; // ≈ 9 frames per second
const MAX_DECODE_WIDTH = 640; // downscale for jsQR speed on mid-range phones

async function createNativeDetector(): Promise<BarcodeDetectorLike | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const formats = (await Ctor.getSupportedFormats?.()) ?? ["qr_code"];
    return formats.includes("qr_code") ? new Ctor({ formats: ["qr_code"] }) : null;
  } catch {
    return null;
  }
}

/**
 * Live camera preview that reports decoded QR text through `onDetect`.
 * Decoding pauses while `paused` is true (e.g. while a result card is showing).
 */
export function CameraView({ onDetect, paused }: { onDetect: (text: string) => void; paused: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null | undefined>(undefined);
  const busyRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(false);
  const pausedRef = useRef(paused);
  const onDetectRef = useRef(onDetect);
  const wantedRef = useRef(true); // the volunteer wants the camera on (vs. stopped by hiding the page)
  const [state, setState] = useState<CameraState>("idle");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
    onDetectRef.current = onDetect;
  }, [paused, onDetect]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    if (mountedRef.current) {
      setTorchOn(false);
      setTorchSupported(false);
    }
  }, []);

  const start = useCallback(async () => {
    if (streamRef.current || startingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return;
    }
    startingRef.current = true;
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!wantedRef.current || document.hidden || streamRef.current) {
        // Unmounted, hidden, or another start already won: release this stream immediately.
        stream.getTracks().forEach((t) => t.stop());
        if (mountedRef.current && !streamRef.current) setState("idle");
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      if (!mountedRef.current) return;
      const track = stream.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      setTorchSupported(Boolean(caps.torch));
      if (detectorRef.current === undefined) detectorRef.current = await createNativeDetector();
      if (!mountedRef.current) return;
      setState("running");
    } catch (e) {
      if (!mountedRef.current) return;
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setState("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "NotReadableError") setState("no-camera");
      else setState("error");
    } finally {
      startingRef.current = false;
    }
  }, []);

  // Start on mount; stop on unmount.
  useEffect(() => {
    mountedRef.current = true;
    wantedRef.current = true;
    const kickoff = setTimeout(() => void start(), 0);
    return () => {
      mountedRef.current = false;
      clearTimeout(kickoff);
      wantedRef.current = false;
      stop();
    };
  }, [start, stop]);

  // Release the camera when the tab/app is hidden; resume when it's visible again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        setState("idle");
      } else if (wantedRef.current) {
        void start();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [start, stop]);

  // Decode loop.
  useEffect(() => {
    if (state !== "running") return;
    const timer = setInterval(async () => {
      const video = videoRef.current;
      if (busyRef.current || pausedRef.current || !video || video.readyState < 2 || !video.videoWidth) return;
      busyRef.current = true;
      try {
        let text: string | null = null;
        const native = detectorRef.current;
        if (native) {
          const codes = await native.detect(video);
          text = codes[0]?.rawValue ?? null;
        } else {
          const scale = Math.min(1, MAX_DECODE_WIDTH / video.videoWidth);
          const w = Math.round(video.videoWidth * scale);
          const h = Math.round(video.videoHeight * scale);
          canvasRef.current ??= document.createElement("canvas");
          const canvas = canvasRef.current;
          canvas.width = w;
          canvas.height = h;
          const g = canvas.getContext("2d", { willReadFrequently: true });
          if (g) {
            g.drawImage(video, 0, 0, w, h);
            const img = g.getImageData(0, 0, w, h);
            text = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
        }
        if (text) onDetectRef.current(text);
      } catch {
        // A failed frame is not an error worth surfacing; try the next one.
      } finally {
        busyRef.current = false;
      }
    }, DECODE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  const message: Partial<Record<CameraState, { title: string; body: string }>> = {
    denied: {
      title: "Camera permission is blocked",
      body: "Allow camera access for this site in your browser settings, then tap Retry. You can also type the pass code below.",
    },
    "no-camera": { title: "No camera found", body: "This device has no usable camera. Use the pass code entry below instead." },
    unsupported: {
      title: "Camera not available here",
      body: "This browser can't open the camera (it needs HTTPS). Use the pass code entry below.",
    },
    error: { title: "Couldn't start the camera", body: "Tap Retry, or use the pass code entry below." },
  };
  const problem = message[state];

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-yrc-ink sm:aspect-video" data-camera-state={state}>
      <video ref={videoRef} className="size-full object-cover" playsInline muted autoPlay aria-label="Camera preview" />

      {state === "running" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <div className="size-3/5 max-h-72 max-w-72 rounded-3xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
        </div>
      )}

      {(state === "starting" || state === "idle") && (
        <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-white/80">Starting camera…</div>
      )}

      {problem && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white" role="alert">
          <p className="text-lg font-extrabold">{problem.title}</p>
          <p className="max-w-xs text-sm text-white/80">{problem.body}</p>
          {state !== "unsupported" && state !== "no-camera" && (
            <Button variant="secondary" size="lg" onClick={() => void start()}>
              Retry
            </Button>
          )}
        </div>
      )}

      {state === "running" && torchSupported && (
        <Button
          type="button"
          size="lg"
          variant="secondary"
          className="absolute right-3 bottom-3 h-11"
          aria-pressed={torchOn}
          onClick={() => void toggleTorch()}
        >
          {torchOn ? "Torch off" : "Torch on"}
        </Button>
      )}
    </div>
  );
}
