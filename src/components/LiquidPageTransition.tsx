import { useEffect, useMemo, useRef, useState } from "react";
import LiquidDrag, { type LiquidDragHandle, type LiquidDragItem } from "./LiquidDrag";

export interface PageTransitionRequest {
  id: number;
  fromTitle: string;
  toTitle: string;
  fromImage: string;
  toImage: string;
  fromBg: string;
  toBg: string;
  onMidpoint: () => void;
}

interface LiquidPageTransitionProps {
  request: PageTransitionRequest;
  onComplete: () => void;
}

/**
 * Full-screen WebGL2 liquid refraction + chromatic dispersion page transition
 * powered directly by React Bits <LiquidDrag />.
 * Swaps the underlying page at the midpoint of the liquid wave, then fades out & disposes WebGL cleanly.
 */
export function LiquidPageTransition({ request, onComplete }: LiquidPageTransitionProps) {
  const liquidRef = useRef<LiquidDragHandle | null>(null);
  const [phase, setPhase] = useState<"running" | "exiting">("running");

  const startedRef = useRef(false);
  const swappedRef = useRef(false);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const items = useMemo<LiquidDragItem[]>(
    () => [
      {
        title: request.fromTitle,
        image: request.fromImage,
        background: request.fromBg,
        color: "#faf2e1",
        imageScale: 0.92,
      },
      {
        title: request.toTitle,
        image: request.toImage,
        background: request.toBg,
        color: "#faf2e1",
        imageScale: 0.96,
      },
    ],
    [
      request.fromBg,
      request.fromImage,
      request.fromTitle,
      request.toBg,
      request.toImage,
      request.toTitle,
    ],
  );

  const runMidpoint = () => {
    if (swappedRef.current) return;
    swappedRef.current = true;
    request.onMidpoint();
  };

  const finishTransition = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    runMidpoint();
    setPhase("exiting");
    const unmountId = window.setTimeout(() => {
      onComplete();
    }, 270);
    timersRef.current.push(unmountId);
  };

  const startWipe = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    requestAnimationFrame(() => {
      liquidRef.current?.go(1);
    });
    const midId = window.setTimeout(() => {
      runMidpoint();
    }, 390);
    timersRef.current.push(midId);
  };

  useEffect(() => {
    // Safety fallback if texture ready callback takes longer or runs in non-WebGL fallback mode
    const fallbackStartId = window.setTimeout(() => {
      startWipe();
    }, 260);
    const hardStopId = window.setTimeout(() => {
      finishTransition();
    }, 1450);
    timersRef.current.push(fallbackStartId, hardStopId);

    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.id]);

  return (
    <div
      className="liquid-page-transition"
      data-phase={phase}
      aria-hidden="true"
    >
      <LiquidDrag
        ref={liquidRef}
        items={items}
        initialIndex={0}
        duration={0.82}
        distortion={1.25}
        dispersion={1.35}
        shine={1.25}
        titleSize={1}
        imageSize={0.88}
        rotateImages={false}
        fontFamily='"Outfit", "Space Grotesk", sans-serif'
        fontWeight={800}
        maxDpr={1.75}
        draggable={false}
        keyboard={false}
        showArrows={false}
        loop={false}
        preloadAll={true}
        releaseContextOnDispose={true}
        onReady={startWipe}
        onTransitionComplete={finishTransition}
        ariaLabel="Page transition"
      />
    </div>
  );
}
