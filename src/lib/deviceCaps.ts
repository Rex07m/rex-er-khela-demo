export interface DeviceCapabilities {
  webglSupported: boolean;
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
  maxPixelRatio: number;
  supportsDeviceOrientation: boolean;
  needsOrientationPermission: boolean;
}

export function detectDeviceCapabilities(): DeviceCapabilities {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isCoarsePointer =
    typeof window !== "undefined" &&
    (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768);

  let webglSupported = false;
  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      const ctx =
        canvas.getContext("webgl2", { powerPreference: "high-performance" }) ||
        canvas.getContext("webgl");
      webglSupported = Boolean(ctx);
    } catch {
      webglSupported = false;
    }
  }

  const hasOrientation =
    typeof window !== "undefined" && "DeviceOrientationEvent" in window;
  const orientationEvent =
    typeof window !== "undefined"
      ? (window.DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<"granted" | "denied">;
        })
      : undefined;

  return {
    webglSupported,
    prefersReducedMotion,
    isCoarsePointer,
    maxPixelRatio: isCoarsePointer ? 1.5 : Math.min(window.devicePixelRatio || 1, 2),
    supportsDeviceOrientation: hasOrientation,
    needsOrientationPermission: typeof orientationEvent?.requestPermission === "function",
  };
}
