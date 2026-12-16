import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Lee QR con la cámara trasera. Usa el detector nativo del navegador cuando existe
 * (Chrome/Android) y jsQR en el resto (iPhone/Safari).
 */
export function useQrScanner(active: boolean, onCode: (value: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "running" | "denied" | "unavailable">("idle");
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let lastScan = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike })
      .BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code"] }) : null;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState("unavailable");
        return;
      }
      setState("starting");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        setState((e as DOMException)?.name === "NotAllowedError" ? "denied" : "unavailable");
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play().catch(() => undefined);
      setState("running");
      tick();
    }

    async function tick() {
      if (stopped) return;
      const video = videoRef.current;
      const now = performance.now();
      if (video && video.readyState >= 2 && now - lastScan > 120) {
        lastScan = now;
        try {
          let value: string | null = null;
          if (detector) {
            const codes = await detector.detect(video);
            value = codes[0]?.rawValue ?? null;
          } else if (ctx) {
            const w = Math.min(640, video.videoWidth);
            const h = Math.round((video.videoHeight / video.videoWidth) * w);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            value = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
          if (value) onCodeRef.current(value);
        } catch {
          /* cuadro ilegible: seguimos */
        }
      }
      raf = requestAnimationFrame(tick);
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  return { videoRef, state };
}
