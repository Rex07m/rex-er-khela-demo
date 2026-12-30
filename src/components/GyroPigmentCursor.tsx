import { useEffect, useMemo, useRef } from "react";
import GlowCursor from "./GlowCursor";

interface GyroPigmentCursorProps {
  disabled?: boolean;
  disableGlow?: boolean;
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function isInteractiveTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  return Boolean(el.closest("a, button, [role='button'], summary, label"));
}

function isTextInputTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  return Boolean(el.closest("input, textarea, select, [contenteditable='true']"));
}

/**
 * Combined Gyroscope Directional Cursor + React Bits <GlowCursor /> WebGL2 fluid glow trail.
 * - Uses the exact requested GlowCursor settings (#5f8bff, intensity 1.3, trailWidth 3, linger 1.4, glow 1.2, clickBurst, theme="dark").
 * - Auto-disables on touch devices, reduced-motion preference, text inputs, and while Creator Arena 3D game is open.
 */
export function GyroPigmentCursor({
  disabled = false,
  disableGlow = false,
}: GyroPigmentCursorProps) {
  const arrowRef = useRef<HTMLDivElement | null>(null);

  const finePointer = useMemo(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }, []);

  const active = !disabled && finePointer;

  useEffect(() => {
    if (!active) return;

    const arrowEl = arrowRef.current;
    if (!arrowEl) return;

    document.body.classList.add("rex-custom-cursor-active");

    let visible = false;
    let overText = false;
    let overInteractive = false;
    let pointerDown = false;

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.5;
    let cursorX = targetX;
    let cursorY = targetY;
    let lastSampleX = targetX;
    let lastSampleY = targetY;
    let angle = -Math.PI * 0.72;
    let targetAngle = angle;
    let lastMoveTime = performance.now();
    let lastFrameTime = performance.now();
    let rafId = 0;
    let running = false;

    const ensureRunning = () => {
      if (running) return;
      running = true;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;

      const x = e.clientX;
      const y = e.clientY;
      lastMoveTime = performance.now();

      overText = isTextInputTarget(e.target);
      overInteractive = isInteractiveTarget(e.target);

      if (!visible) {
        visible = true;
        cursorX = x;
        cursorY = y;
        lastSampleX = x;
        lastSampleY = y;
      }

      targetX = x;
      targetY = y;

      const dx = x - lastSampleX;
      const dy = y - lastSampleY;
      const dist = Math.hypot(dx, dy);

      if (dist >= 2.2) {
        targetAngle = Math.atan2(dy, dx);
        lastSampleX = x;
        lastSampleY = y;
      }

      ensureRunning();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointerDown = true;
      overText = isTextInputTarget(e.target);
      overInteractive = isInteractiveTarget(e.target);
      ensureRunning();
    };

    const onPointerUp = () => {
      pointerDown = false;
      ensureRunning();
    };

    const onPointerLeave = () => {
      visible = false;
      arrowEl.style.opacity = "0";
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const posFactor = 1 - Math.exp(-dt * 28);
      cursorX += (targetX - cursorX) * posFactor;
      cursorY += (targetY - cursorY) * posFactor;

      const rotFactor = 1 - Math.exp(-dt * 18);
      angle = lerpAngle(angle, targetAngle, rotFactor);

      if (visible && !overText) {
        const scale = pointerDown ? 0.82 : overInteractive ? 1.18 : 1.0;
        arrowEl.style.opacity = "1";
        arrowEl.style.transform = `translate3d(${cursorX.toFixed(1)}px, ${cursorY.toFixed(1)}px, 0) rotate(${angle.toFixed(3)}rad) scale(${scale})`;
        arrowEl.dataset.interactive = overInteractive ? "true" : "false";
      } else {
        arrowEl.style.opacity = "0";
      }

      const idleMs = now - lastMoveTime;
      const posSettled = Math.hypot(targetX - cursorX, targetY - cursorY) < 0.25;
      if (idleMs > 450 && posSettled) {
        running = false;
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      document.body.classList.remove("rex-custom-cursor-active");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [active]);

  if (!active) return null;

  return (
    <>
      {!disableGlow && (
        <GlowCursor
          color="#ff2a42"
          secondaryColor="#b81128"
          intensity={1.3}
          trailWidth={3}
          linger={1.4}
          glow={1.2}
          clickBurst
          theme="dark"
          enabled={active}
          className="rex-glow-cursor-layer"
        />
      )}
      <div ref={arrowRef} className="rex-gyro-cursor" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
          <path
            d="M23.5 13L4.5 4.2L9.2 13L4.5 21.8L23.5 13Z"
            className="rex-gyro-arrow-shape"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </>
  );
}
