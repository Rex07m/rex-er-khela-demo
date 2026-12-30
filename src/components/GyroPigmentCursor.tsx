import { useEffect, useRef } from "react";

interface GyroPigmentCursorProps {
  disabled?: boolean;
}

interface TrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  age: number;
  maxAge: number;
  hueShift: number;
  interactive: boolean;
}

interface InkDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
  interactive: boolean;
}

const MAX_TRAIL = 56;
const MAX_DROPLETS = 32;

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
 * Combined Gyroscope Directional Cursor + Pigment Ink-Brush Trail
 * - Free, zero-dependency implementation styled to REX ER KHELA tokens (#FF2A42 crimson + #2CE6FF cyan + #FAF2E1 cream)
 * - Auto-disables on touch devices, reduced-motion preference, text inputs, and while Creator Arena 3D game is open.
 */
export function GyroPigmentCursor({ disabled = false }: GyroPigmentCursorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (disabled) return;
    if (typeof window === "undefined") return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;

    const canvas = canvasRef.current;
    const arrowEl = arrowRef.current;
    if (!canvas || !arrowEl) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    document.body.classList.add("rex-custom-cursor-active");

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const trail: TrailPoint[] = [];
    const droplets: InkDroplet[] = [];

    let visible = false;
    let overText = false;
    let overInteractive = false;
    let pointerDown = false;

    let targetX = viewW * 0.5;
    let targetY = viewH * 0.5;
    let cursorX = targetX;
    let cursorY = targetY;
    let lastSampleX = targetX;
    let lastSampleY = targetY;
    // Default resting angle: sleek upper-left pointer (-135deg = pointing top-left like a classic cursor)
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
      const now = performance.now();
      lastMoveTime = now;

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
        // Turn the gyroscope arrow cleanly toward the pointer's movement vector!
        targetAngle = Math.atan2(dy, dx);

        // Velocity-responsive ink brush thickness (lush & bold on medium glides, tapered whip on fast flicks)
        const speedNorm = Math.min(1, dist / 46);
        const brushWidth = overInteractive ? 11 - speedNorm * 4 : 15 - speedNorm * 6.5;

        if (!overText) {
          // Interpolate sub-steps on fast flicks so ink strokes stay silky continuous
          const steps = Math.min(4, Math.max(1, Math.floor(dist / 10)));
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            trail.push({
              x: lastSampleX + dx * t,
              y: lastSampleY + dy * t,
              vx: dx * 0.08,
              vy: dy * 0.08,
              width: brushWidth,
              age: 0,
              maxAge: 0.48,
              hueShift: (now * 0.001) % 1,
              interactive: overInteractive,
            });
            if (trail.length > MAX_TRAIL) trail.shift();
          }

          // Subtle pigment ink micro-splatters when flicking swiftly!
          if (dist > 20 && droplets.length < MAX_DROPLETS && Math.random() < 0.65) {
            const scatter = (Math.random() - 0.5) * 1.4;
            const moveAng = Math.atan2(dy, dx) + scatter;
            const spd = 24 + Math.random() * 68;
            droplets.push({
              x,
              y,
              vx: Math.cos(moveAng) * spd,
              vy: Math.sin(moveAng) * spd,
              radius: 1.4 + Math.random() * 2.4,
              age: 0,
              maxAge: 0.34 + Math.random() * 0.24,
              interactive: overInteractive,
            });
          }
        }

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

      // Ink burst splatter on click!
      if (!overText) {
        for (let i = 0; i < 6; i++) {
          if (droplets.length >= MAX_DROPLETS) droplets.shift();
          const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
          const spd = 38 + Math.random() * 58;
          droplets.push({
            x: e.clientX,
            y: e.clientY,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            radius: 1.8 + Math.random() * 2.3,
            age: 0,
            maxAge: 0.38,
            interactive: overInteractive,
          });
        }
      }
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

      // Smooth spring follow & gyroscope rotation for the directional arrow
      const posFactor = 1 - Math.exp(-dt * 28);
      cursorX += (targetX - cursorX) * posFactor;
      cursorY += (targetY - cursorY) * posFactor;

      const rotFactor = 1 - Math.exp(-dt * 18);
      angle = lerpAngle(angle, targetAngle, rotFactor);

      // Update arrow DOM element directly via GPU transform (zero React re-renders!)
      if (visible && !overText) {
        const scale = pointerDown ? 0.82 : overInteractive ? 1.18 : 1.0;
        arrowEl.style.opacity = "1";
        arrowEl.style.transform = `translate3d(${cursorX.toFixed(1)}px, ${cursorY.toFixed(1)}px, 0) rotate(${angle.toFixed(3)}rad) scale(${scale})`;
        arrowEl.dataset.interactive = overInteractive ? "true" : "false";
      } else {
        arrowEl.style.opacity = "0";
      }

      // Age trail points & pigment droplets
      for (let i = trail.length - 1; i >= 0; i--) {
        const pt = trail[i];
        pt.age += dt;
        pt.x += pt.vx * dt * 5;
        pt.y += pt.vy * dt * 5;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        if (pt.age >= pt.maxAge) {
          trail.splice(i, 1);
        }
      }

      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.age += dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.9;
        d.vy *= 0.9;
        if (d.age >= d.maxAge) {
          droplets.splice(i, 1);
        }
      }

      // Draw Pigment Ink-Brush Ribbon on Canvas 2D
      ctx.clearRect(0, 0, viewW, viewH);

      if (trail.length >= 2) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (let i = 1; i < trail.length; i++) {
          const p0 = trail[i - 1];
          const p1 = trail[i];
          const lifeFrac = Math.max(0, 1 - p1.age / p1.maxAge);
          const taper = (i / trail.length) * lifeFrac;
          if (taper <= 0.02) continue;

          // Blend REX Crimson (#FF2A42) -> Ember Coral -> Neon Cyan (#2CE6FF)
          const r = p1.interactive ? 44 : Math.round(255 - (1 - taper) * 35);
          const g = p1.interactive ? 230 : Math.round(42 + (1 - lifeFrac) * 78);
          const b = p1.interactive ? 255 : Math.round(66 + (1 - taper) * 145);

          // Soft pigment bleed outer halo
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(taper * 0.24).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, p1.width * taper * 1.9);
          ctx.stroke();

          // Core saturated ink brush stroke
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(taper * 0.72).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, p1.width * taper * 0.82);
          ctx.stroke();
        }
      }

      // Draw Pigment Ink Droplets
      for (const d of droplets) {
        const frac = Math.max(0, 1 - d.age / d.maxAge);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * frac, 0, Math.PI * 2);
        ctx.fillStyle = d.interactive
          ? `rgba(44, 230, 255, ${(frac * 0.75).toFixed(3)})`
          : `rgba(255, 42, 66, ${(frac * 0.72).toFixed(3)})`;
        ctx.fill();
      }

      // Sleep RAF loop cleanly once ink fades and cursor stops moving (0% idle CPU!)
      const idleMs = now - lastMoveTime;
      const posSettled = Math.hypot(targetX - cursorX, targetY - cursorY) < 0.25;
      if (idleMs > 650 && posSettled && trail.length === 0 && droplets.length === 0) {
        running = false;
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      document.body.classList.remove("rex-custom-cursor-active");
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <>
      <canvas ref={canvasRef} className="rex-pigment-canvas" aria-hidden="true" />
      <div ref={arrowRef} className="rex-gyro-cursor" aria-hidden="true">
        {/* Directional Gyroscope Chevron pointing strictly along +X (0 rad) so atan2(dy, dx) aligns tip perfectly! */}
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
