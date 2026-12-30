import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";
import { formatIndianNumber } from "@/lib/PortfolioContext";

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 32, restDelta: 0.001 });
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="no-print fixed top-0 left-0 right-0 z-50 h-[3px] origin-left rounded-full bg-gradient-to-r from-[#dc2626] via-[#faf2e1] to-[#f59e0b]"
      style={{ scaleX }}
    />
  );
}

export function AnimatedCounter({
  value,
  suffix = "",
  prefix = "",
  fallbackText = "Set in Admin",
  className = "",
}: {
  value: number | null | undefined;
  suffix?: string;
  prefix?: string;
  fallbackText?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === null || value === undefined) return;
    if (!inView || reduced) {
      setDisplay(value);
      return;
    }

    const controls = animate(0, value, {
      duration: 1.05,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });

    return () => controls.stop();
  }, [value, inView, reduced]);

  if (value === null || value === undefined) {
    return (
      <span ref={ref} className={`text-[var(--text-body)] ${className}`}>
        {fallbackText}
      </span>
    );
  }

  return (
    <span ref={ref} className={className}>
      {prefix}
      {formatIndianNumber(display)}
      {suffix}
    </span>
  );
}

export function RevealBlock({
  children,
  delay = 0,
  className = "",
  y = 20,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  y?: number;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.42, delay: Math.min(delay, 0.16), ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function OrbWaveDivider({ label }: { label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const reduced = useReducedMotion();

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="relative flex h-16 items-center justify-center gap-2.5 overflow-hidden border-y border-[var(--border-glass)] bg-[var(--bg-deep)]/75 px-4"
    >
      <span className="font-mono-tech z-10 rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)] px-4 py-1 text-[11px] tracking-[0.14em] text-[var(--bg-cream)] uppercase">
        {label}
      </span>
      <div className="hidden items-center gap-2 sm:flex">
        {Array.from({ length: 14 }, (_, i) => (
          <motion.span
            key={i}
            initial={reduced ? false : { opacity: 0, scale: 0.2, y: 8 }}
            animate={
              inView
                ? {
                    opacity: i % 3 === 0 ? 0.95 : 0.7,
                    scale: 1,
                    y: 0,
                  }
                : undefined
            }
            transition={{
              duration: 0.4,
              delay: reduced ? 0 : (i % 5) * 0.06,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={`block h-2.5 w-2.5 rounded-full ${
              i % 3 === 0
                ? "bg-[var(--accent-red-glow)] shadow-[0_0_10px_rgba(255,59,71,0.75)]"
                : i % 2 === 0
                  ? "bg-[var(--bg-cream)] shadow-[0_0_10px_rgba(250,242,225,0.6)]"
                  : "bg-[var(--accent-amber)] shadow-[0_0_10px_rgba(245,158,11,0.65)]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function TiltCard({
  children,
  className = "",
  glowColor = "rgba(220, 38, 38, 0.2)",
}: {
  children: ReactNode;
  className?: string;
  glowColor?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [transform, setTransform] = useState("perspective(1000px) rotateX(0deg) rotateY(0deg)");
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (reduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 6;
    const ry = (px - 0.5) * 6;
    setTransform(
      `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(1.01,1.01,1.01)`,
    );
    setSpot({ x: px * 100, y: py * 100, active: true });
  }

  function handleLeave() {
    setTransform("perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)");
    setSpot((prev) => ({ ...prev, active: false }));
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform,
        transformStyle: "preserve-3d",
        transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`relative overflow-hidden rounded-[26px] ${className}`}
    >
      {spot.active && !reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(300px circle at ${spot.x}% ${spot.y}%, ${glowColor}, transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function PageShellMotion({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
