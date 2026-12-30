import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

export function FloatingCube3D({ className = "" }: { className?: string }) {
  return (
    <div className={`cube-scene-3d ${className}`} aria-hidden="true">
      <div className="cube-mesh-3d">
        <div className="cube-face-3d cube-face-front" />
        <div className="cube-face-3d cube-face-back" />
        <div className="cube-face-3d cube-face-right" />
        <div className="cube-face-3d cube-face-left" />
        <div className="cube-face-3d cube-face-top" />
        <div className="cube-face-3d cube-face-bottom" />
      </div>
    </div>
  );
}

export function FloatingOrb3D({
  size = 56,
  variant = "red",
  className = "",
}: {
  size?: number;
  variant?: "red" | "cream" | "amber";
  className?: string;
}) {
  const bg =
    variant === "cream"
      ? "radial-gradient(circle at 30% 28%, #ffffff 0%, #faf2e1 52%, #a68d65 100%)"
      : variant === "amber"
        ? "radial-gradient(circle at 30% 28%, #fef3c7 0%, #f59e0b 50%, #78350f 100%)"
        : "radial-gradient(circle at 30% 28%, #fecaca 0%, #dc2626 48%, #450a0a 100%)";

  const glow =
    variant === "cream"
      ? "0 18px 36px -8px rgba(250, 242, 225, 0.45)"
      : variant === "amber"
        ? "0 18px 36px -8px rgba(245, 158, 11, 0.5)"
        : "0 18px 36px -8px rgba(220, 38, 38, 0.62)";

  return (
    <div
      aria-hidden="true"
      className={`animate-float-3d rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: bg,
        boxShadow: glow,
      }}
    />
  );
}

export function Canvas3DPolyhedron({
  size = 240,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const t = (1 + Math.sqrt(5)) / 2;
    const rawVerts: Array<[number, number, number]> = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ];
    const verts = rawVerts.map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return [x / len, y / len, z / len] as [number, number, number];
    });

    const edges: Array<[number, number]> = [
      [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
      [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
      [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
      [4, 9], [2, 4], [6, 2], [8, 6], [9, 8],
      [5, 9], [9, 1], [1, 8], [8, 7], [7, 6],
      [6, 10], [10, 2], [2, 11], [11, 4], [4, 5],
    ];

    let angleX = 0.4;
    let angleY = 0.2;
    let rafId = 0;

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.34;

      const sinX = Math.sin(angleX);
      const cosX = Math.cos(angleX);
      const sinY = Math.sin(angleY);
      const cosY = Math.cos(angleY);

      const projected = verts.map(([x, y, z]) => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const depth = 3.2 / (3.2 - z2);
        return {
          px: cx + x1 * radius * depth,
          py: cy + y2 * radius * depth,
          z: z2,
        };
      });

      const sortedEdges = edges
        .map(([a, b]) => ({
          a: projected[a],
          b: projected[b],
          avgZ: (projected[a].z + projected[b].z) / 2,
        }))
        .sort((e1, e2) => e1.avgZ - e2.avgZ);

      for (const edge of sortedEdges) {
        const alpha = 0.24 + ((edge.avgZ + 1) / 2) * 0.7;
        ctx.beginPath();
        ctx.moveTo(edge.a.px, edge.a.py);
        ctx.lineTo(edge.b.px, edge.b.py);
        ctx.strokeStyle =
          edge.avgZ > 0
            ? `rgba(255, 59, 71, ${alpha.toFixed(2)})`
            : `rgba(250, 242, 225, ${alpha.toFixed(2)})`;
        ctx.lineWidth = edge.avgZ > 0 ? 1.9 : 1.1;
        ctx.stroke();
      }

      for (const pt of projected) {
        const nodeAlpha = 0.35 + ((pt.z + 1) / 2) * 0.65;
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, pt.z > 0 ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = pt.z > 0.2 ? `rgba(250, 242, 225, ${nodeAlpha})` : `rgba(245, 158, 11, ${nodeAlpha})`;
        ctx.fill();
      }

      if (!reduced) {
        angleX += 0.008;
        angleY += 0.013;
        rafId = requestAnimationFrame(render);
      }
    }

    render();
    return () => cancelAnimationFrame(rafId);
  }, [size, reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
