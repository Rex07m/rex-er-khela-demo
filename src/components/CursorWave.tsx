import { useEffect, useRef } from "react";

interface CursorWaveProps {
  disabled?: boolean;
  className?: string;
  spacing?: number;
  variant?: "ambient" | "banner";
}

interface WavePulse {
  x: number;
  y: number;
  radius: number;
  speed: number;
  strength: number;
  hue: "crimson" | "cyan";
}

/**
 * Interactive Cursor Wave — A grid of geometric shapes (+, diamonds, dots)
 * that ripples outward in smooth waves wherever the cursor glides or clicks.
 * Auto-sleeps when waves settle so idle CPU usage stays at 0%.
 */
export function CursorWave({
  disabled = false,
  className = "",
  spacing = 36,
  variant = "ambient",
}: CursorWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (disabled || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let rect = canvas.getBoundingClientRect();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStatic();
    };

    const pulses: WavePulse[] = [];
    let pointerX = -9999;
    let pointerY = -9999;
    let lastEmitX = -9999;
    let lastEmitY = -9999;
    let pointerActive = false;
    let rafId = 0;
    let running = false;
    let lastTime = performance.now();

    const drawGrid = () => {
      ctx.clearRect(0, 0, w, h);

      const cols = Math.ceil(w / spacing) + 1;
      const rows = Math.ceil(h / spacing) + 1;
      const offsetX = (w - (cols - 1) * spacing) * 0.5;
      const offsetY = (h - (rows - 1) * spacing) * 0.5;

      const baseAlpha = variant === "banner" ? 0.16 : 0.085;
      const proxRadius = variant === "banner" ? 160 : 185;

      for (let r = 0; r < rows; r++) {
        const gy = offsetY + r * spacing;
        for (let c = 0; c < cols; c++) {
          const gx = offsetX + c * spacing;

          let waveAmp = 0;
          let pushX = 0;
          let pushY = 0;
          let cyanMix = 0;

          // Live cursor proximity crest
          if (pointerActive) {
            const dx = gx - pointerX;
            const dy = gy - pointerY;
            const d = Math.hypot(dx, dy);
            if (d < proxRadius && d > 0.001) {
              const p = 1 - d / proxRadius;
              const smooth = p * p;
              waveAmp += smooth * 0.78;
              pushX += (dx / d) * smooth * 9;
              pushY += (dy / d) * smooth * 9;
            }
          }

          // Expanding concentric ripple rings
          for (const pulse of pulses) {
            const dx = gx - pulse.x;
            const dy = gy - pulse.y;
            const d = Math.hypot(dx, dy);
            const band = Math.abs(d - pulse.radius);
            const bandWidth = 52;
            if (band < bandWidth && d > 0.001) {
              const crest = Math.cos((band / bandWidth) * Math.PI * 0.5) * pulse.strength;
              waveAmp += crest;
              pushX += (dx / d) * crest * 11;
              pushY += (dy / d) * crest * 11;
              if (pulse.hue === "cyan") cyanMix = Math.max(cyanMix, crest);
            }
          }

          const energy = Math.min(1.2, waveAmp);
          const alpha = Math.min(0.88, baseAlpha + energy * (variant === "banner" ? 0.62 : 0.44));
          if (alpha < 0.03) continue;

          const x = gx + pushX;
          const y = gy + pushY;
          const size = (variant === "banner" ? 3.0 : 2.3) + energy * 3.8;
          const shapeType = (r + c) % 3;

          if (energy > 0.08) {
            const useCyan = cyanMix > 0.25 || (r + c) % 2 === 0;
            ctx.strokeStyle = useCyan
              ? `rgba(44, 230, 255, ${alpha.toFixed(3)})`
              : `rgba(255, 42, 66, ${alpha.toFixed(3)})`;
            ctx.fillStyle = ctx.strokeStyle;
          } else {
            ctx.strokeStyle = `rgba(250, 242, 225, ${alpha.toFixed(3)})`;
            ctx.fillStyle = ctx.strokeStyle;
          }

          ctx.save();
          ctx.translate(x, y);
          if (energy > 0.04) {
            ctx.rotate(energy * 0.85);
          }

          if (shapeType === 0) {
            // Crisp diamond shape
            ctx.beginPath();
            ctx.moveTo(0, -size);
            ctx.lineTo(size, 0);
            ctx.lineTo(0, size);
            ctx.lineTo(-size, 0);
            ctx.closePath();
            ctx.lineWidth = 1.25;
            ctx.stroke();
          } else if (shapeType === 1) {
            // Crisp esports crosshair plus (+)
            ctx.beginPath();
            ctx.moveTo(-size, 0);
            ctx.lineTo(size, 0);
            ctx.moveTo(0, -size);
            ctx.lineTo(0, size);
            ctx.lineWidth = 1.3;
            ctx.stroke();
          } else {
            // Glowing dot/ring node
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(1.2, size * 0.55), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    };

    const drawStatic = () => {
      drawGrid();
    };

    const ensureRunning = () => {
      if (running) return;
      running = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.radius += p.speed * dt;
        p.strength *= Math.pow(0.24, dt);
        if (p.strength < 0.025 || p.radius > Math.max(w, h) * 1.1) {
          pulses.splice(i, 1);
        }
      }

      drawGrid();

      if (pulses.length === 0 && !pointerActive) {
        running = false;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const emitPulse = (x: number, y: number, strength: number, hue: "crimson" | "cyan") => {
      pulses.push({ x, y, radius: 6, speed: 340, strength, hue });
      if (pulses.length > 14) pulses.shift();
      ensureRunning();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const inside = lx >= -80 && ly >= -80 && lx <= rect.width + 80 && ly <= rect.height + 80;
      pointerActive = inside;
      if (!inside) return;

      pointerX = lx;
      pointerY = ly;

      if (Math.hypot(lx - lastEmitX, ly - lastEmitY) > 58) {
        emitPulse(lx, ly, 0.58, Math.random() > 0.45 ? "cyan" : "crimson");
        lastEmitX = lx;
        lastEmitY = ly;
      } else {
        ensureRunning();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx < 0 || ly < 0 || lx > rect.width || ly > rect.height) return;
      emitPulse(lx, ly, 1.0, "crimson");
      emitPulse(lx, ly, 0.72, "cyan");
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [disabled, spacing, variant]);

  if (disabled) return null;

  return <canvas ref={canvasRef} className={`rex-cursor-wave ${className}`.trim()} aria-hidden="true" />;
}
