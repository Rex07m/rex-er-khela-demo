import {
  ArrowRight,
  Download,
  Flame,
  Gamepad2,
  Shuffle,
  Sparkles,
  Zap,
} from "lucide-react";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";
import RotatingText from "./RotatingText";
import "../styles/start-page.css";

interface StartPageProps {
  content: SiteContent;
  webglActive: boolean;
  prefersReducedMotion: boolean;
  onEnterPortfolio: (sectionId?: string) => void;
  onPlayClick: () => void;
  onBounceShapes: () => void;
}

interface StickerItem {
  id: string;
  emoji: string;
  label: string;
  tone: "crimson" | "cyan" | "amber" | "obsidian";
  xPct: number;
  yPct: number;
  rot: number;
  z: number;
}

interface HypePop {
  id: number;
  text: string;
  leftPct: number;
  topPct: number;
}

const INITIAL_STICKERS: StickerItem[] = [
  { id: "rex", emoji: "🎮", label: "REX ER KHELA", tone: "crimson", xPct: 6, yPct: 21, rot: -4, z: 1 },
  { id: "bn", emoji: "🔥", label: "রেক্স এর খেলা", tone: "obsidian", xPct: 47, yPct: 18, rot: 4, z: 2 },
  { id: "reels", emoji: "🎬", label: "9:16 REELS", tone: "cyan", xPct: 10, yPct: 48, rot: 3, z: 3 },
  { id: "smp", emoji: "👑", label: "BANGALIANA SMP", tone: "amber", xPct: 38, yPct: 47, rot: -3, z: 4 },
  { id: "moon", emoji: "🌙", label: "MOON ARENA", tone: "obsidian", xPct: 8, yPct: 74, rot: -2, z: 5 },
  { id: "handle", emoji: "⚡", label: "@REXERKHELA", tone: "crimson", xPct: 46, yPct: 73, rot: 4, z: 6 },
];

const HYPE_CALLOUTS = ["+1 HYPE!", "GG!", "🔥 OP!", "রেক্স!", "CLUTCH!", "👑 PRO!"];

export function StartPage({
  content,
  webglActive,
  prefersReducedMotion,
  onEnterPortfolio,
  onPlayClick,
  onBounceShapes,
}: StartPageProps) {
  const { brand, stats, game } = content;
  const boardRef = useRef<HTMLDivElement | null>(null);
  const topZRef = useRef(10);
  const popIdRef = useRef(1);

  const [stickers, setStickers] = useState<StickerItem[]>(INITIAL_STICKERS);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number; moved: boolean }>({
    dx: 0,
    dy: 0,
    moved: false,
  });

  const [hypeCount, setHypeCount] = useState(0);
  const [hypePops, setHypePops] = useState<HypePop[]>([]);

  const rotatingWords = [
    brand.heroHeadlineAccent,
    "BENGALI GAMING.",
    "CREATOR ARENA.",
    "PLAY & EXPLORE.",
  ];

  function handleShuffleStickers() {
    setStickers((prev) =>
      prev.map((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const xPct = Math.round(6 + col * 42 + (Math.random() * 10 - 3));
        const yPct = Math.round(18 + row * 27 + (Math.random() * 8 - 4));
        const rot = Math.round(Math.random() * 16 - 8);
        return { ...item, xPct: Math.max(4, Math.min(58, xPct)), yPct: Math.max(16, Math.min(78, yPct)), rot };
      }),
    );
    if (webglActive) onBounceShapes();
  }

  function handleStickerDown(e: ReactPointerEvent<HTMLButtonElement>, sticker: StickerItem) {
    const board = boardRef.current;
    if (!board) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const boardRect = board.getBoundingClientRect();
    const stickerRect = e.currentTarget.getBoundingClientRect();
    dragOffsetRef.current = {
      dx: e.clientX - stickerRect.left,
      dy: e.clientY - stickerRect.top,
      moved: false,
    };
    topZRef.current += 1;
    const nextZ = topZRef.current;
    setDraggingId(sticker.id);
    setStickers((prev) =>
      prev.map((s) => (s.id === sticker.id ? { ...s, z: nextZ } : s)),
    );
    // Keep boardRect referenced cleanly
    void boardRect;
  }

  function handleStickerMove(e: ReactPointerEvent<HTMLButtonElement>, stickerId: string) {
    if (draggingId !== stickerId) return;
    const board = boardRef.current;
    if (!board) return;
    const boardRect = board.getBoundingClientRect();
    const elWidth = e.currentTarget.offsetWidth;
    const elHeight = e.currentTarget.offsetHeight;
    const rawX = e.clientX - boardRect.left - dragOffsetRef.current.dx;
    const rawY = e.clientY - boardRect.top - dragOffsetRef.current.dy;
    const clampedX = Math.max(6, Math.min(boardRect.width - elWidth - 6, rawX));
    const clampedY = Math.max(36, Math.min(boardRect.height - elHeight - 8, rawY));
    dragOffsetRef.current.moved = true;

    const xPct = (clampedX / Math.max(1, boardRect.width)) * 100;
    const yPct = (clampedY / Math.max(1, boardRect.height)) * 100;

    setStickers((prev) =>
      prev.map((s) => (s.id === stickerId ? { ...s, xPct, yPct } : s)),
    );
  }

  function handleStickerUp(e: ReactPointerEvent<HTMLButtonElement>, stickerId: string) {
    if (draggingId !== stickerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasTap = !dragOffsetRef.current.moved;
    setDraggingId(null);
    if (wasTap) {
      // Fun bounce tilt on tap!
      const newRot = Math.round(Math.random() * 18 - 9);
      setStickers((prev) =>
        prev.map((s) => (s.id === stickerId ? { ...s, rot: newRot } : s)),
      );
      triggerHype(false);
    }
  }

  function triggerHype(fromButton: boolean) {
    setHypeCount((prev) => {
      const next = prev + 1;
      if (webglActive && (fromButton ? next % 3 === 0 : true)) {
        onBounceShapes();
      }
      return next;
    });

    const id = popIdRef.current++;
    const label = HYPE_CALLOUTS[id % HYPE_CALLOUTS.length];
    const leftPct = 22 + Math.random() * 56;
    const topPct = 36 + Math.random() * 24;
    setHypePops((prev) => [...prev.slice(-6), { id, text: label, leftPct, topPct }]);
    window.setTimeout(() => {
      setHypePops((prev) => prev.filter((p) => p.id !== id));
    }, 880);
  }

  const meterPct = Math.min(100, (hypeCount % 10) * 10 || (hypeCount > 0 ? 100 : 12));
  const hypeRank =
    hypeCount >= 20
      ? "LEGENDARY SQUAD!"
      : hypeCount >= 10
        ? "ON FIRE!"
        : hypeCount >= 5
          ? "HYPE BUILDING!"
          : "Tap or drag stickers!";

  return (
    <div className="start-page">
      <div className="container hero-container">
        <div className="start-topbar">
          <div className="start-live-pill">
            <span className="start-live-dot" aria-hidden="true" />
            <span>
              {brand.brandName} · {brand.bengaliName}
            </span>
          </div>

          <div className="start-topbar-actions">
            {webglActive && (
              <button type="button" className="scene-pill-btn" onClick={onBounceShapes}>
                <Sparkles size={14} aria-hidden="true" />
                <span>Bounce 3D Shapes</span>
              </button>
            )}
            <button type="button" className="scene-pill-btn" onClick={handleShuffleStickers}>
              <Shuffle size={14} aria-hidden="true" />
              <span>Shuffle Stickers</span>
            </button>
            <button
              type="button"
              className="scene-pill-btn"
              onClick={() => onEnterPortfolio()}
            >
              <span>Skip to Portfolio</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <section className="start-bento" aria-labelledby="start-page-heading">
          <div className="start-portal-col">
            <div className="start-creator-row">
              <div className="start-avatar-ring">
                <img src={brand.avatar} alt={brand.creatorName} width={54} height={54} />
              </div>
              <div>
                <div className="start-greeting-badge">
                  <Flame size={15} aria-hidden="true" />
                  <span>নমস্কার! Welcome to REX&apos;s Playground</span>
                </div>
                <div className="start-creator-sub">
                  {brand.creatorName} ({brand.handle}) · {stats.instagram.followers.toLocaleString()} IG Followers
                </div>
              </div>
            </div>

            <h1 id="start-page-heading" className="start-title">
              <ProximityHeading
                as="span"
                label="WELCOME TO REX."
                className="start-title-static"
                radius={140}
                fromWeight={580}
                toWeight={900}
                fromColor="#faf2e1"
                toColor="#ffffff"
                scale={1.04}
                lift={0.03}
              />
              <RotatingText
                texts={rotatingWords}
                effect="slide"
                direction="up"
                highlight={true}
                highlightColor="#ff2a42"
                staggerFrom="last"
                staggerDuration={0.025}
                rotationInterval={2400}
                auto={!prefersReducedMotion}
                pauseOnHover={true}
                mainClassName="start-rotating-pill"
                splitLevelClassName="hero-rotating-split"
              />
            </h1>

            <p className="start-copy">
              Play with the floating 3D shapes, toss the creator stickers around, smash the Hype button — or jump straight into the full brand portfolio, verified stats, and 3D Moon Arena shooter.
            </p>

            <div className="start-cta-row">
              <button
                type="button"
                className="btn btn-primary start-enter-btn"
                onClick={() => onEnterPortfolio()}
              >
                <span>Enter Portfolio</span>
                <ArrowRight size={19} aria-hidden="true" />
              </button>

              <button type="button" className="btn btn-play" onClick={onPlayClick}>
                <Gamepad2 size={20} aria-hidden="true" />
                <span>{game.ctaLabel}</span>
              </button>

              <a
                href={brand.mediaKitPdf}
                download="REX-ER-KHELA-Media-Kit.pdf"
                className="btn btn-glass"
              >
                <Download size={18} aria-hidden="true" />
                <span>Media Kit PDF</span>
              </a>
            </div>

            <div className="start-quick-jumps" aria-label="Quick section shortcuts">
              <span className="start-jump-label">Jump to:</span>
              <button
                type="button"
                className="start-jump-chip"
                onClick={() => onEnterPortfolio("about")}
              >
                About REX
              </button>
              <button
                type="button"
                className="start-jump-chip"
                onClick={() => onEnterPortfolio("stats")}
              >
                Verified Stats
              </button>
              <button
                type="button"
                className="start-jump-chip"
                onClick={() => onEnterPortfolio("services")}
              >
                Packages
              </button>
              <button
                type="button"
                className="start-jump-chip"
                onClick={() => onEnterPortfolio("contact")}
              >
                Work With Me
              </button>
            </div>
          </div>

          <div className="start-toy-col">
            <div ref={boardRef} className="sticker-board" aria-label="Interactive draggable creator stickers">
              <div className="sticker-board-head">
                <span>Interactive Sticker Deck</span>
                <span>Drag or tap to play</span>
              </div>

              {stickers.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  className={`playful-sticker tone-${sticker.tone}${draggingId === sticker.id ? " is-dragging" : ""}`}
                  style={{
                    left: `${sticker.xPct}%`,
                    top: `${sticker.yPct}%`,
                    zIndex: sticker.z,
                    transform: `rotate(${sticker.rot}deg) scale(${draggingId === sticker.id ? 1.07 : 1})`,
                  }}
                  onPointerDown={(e) => handleStickerDown(e, sticker)}
                  onPointerMove={(e) => handleStickerMove(e, sticker.id)}
                  onPointerUp={(e) => handleStickerUp(e, sticker.id)}
                  onPointerCancel={(e) => handleStickerUp(e, sticker.id)}
                >
                  <span aria-hidden="true">{sticker.emoji}</span>
                  <span>{sticker.label}</span>
                </button>
              ))}
            </div>

            <div className="hype-toy-card">
              {hypePops.map((pop) => (
                <span
                  key={pop.id}
                  className="hype-floater"
                  style={{ left: `${pop.leftPct}%`, top: `${pop.topPct}%` }}
                  aria-hidden="true"
                >
                  {pop.text}
                </span>
              ))}

              <div className="hype-top-row">
                <span className="hype-title">REX Hype Meter</span>
                <span className="hype-combo-pill">COMBO x{hypeCount}</span>
              </div>

              <div className="hype-meter-track" role="progressbar" aria-valuenow={meterPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="hype-meter-fill" style={{ width: `${meterPct}%` }} />
              </div>

              <div className="hype-btn-row">
                <button
                  type="button"
                  className="hype-tap-btn"
                  onClick={() => triggerHype(true)}
                >
                  <Zap size={16} aria-hidden="true" />
                  <span>Tap to Hype!</span>
                </button>
                <span className="hype-status-note">{hypeRank}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
