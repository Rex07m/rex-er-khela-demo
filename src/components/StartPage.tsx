import { ArrowRight, Download, Gamepad2 } from "lucide-react";
import { useEffect, useState } from "react";
import { assetUrl } from "../lib/assetUrl";
import type { PageKey } from "../lib/routes";
import type { SiteContent } from "../types/content";
import ScrollExpand from "./ScrollExpand";
import ShapeGrid from "./ShapeGrid";
import TechText from "./TechText";
import "../styles/start-page.css";

interface StartPageProps {
  content: SiteContent;
  prefersReducedMotion: boolean;
  onNavigate: (page: PageKey) => void;
  onPlayClick: () => void;
}

export function StartPage({
  content,
  prefersReducedMotion,
  onNavigate,
  onPlayClick,
}: StartPageProps) {
  const { brand, stats, game } = content;
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches
      : false,
  );

  useEffect(() => {
    const onResize = () =>
      setIsMobile(window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className="start-page start-theme-logo">
      {/* Full-Viewport Extended REX Logo Background + Restored Ambient Lights */}
      <div className="start-logo-backdrop" aria-hidden="true">
        <img
          src={assetUrl("/assets/rex-logo-bg-extended.jpg")}
          alt=""
          className="start-logo-bg-img"
        />
        <div className="start-logo-vignette" />
      </div>

      {/* Interactive React Bits <ShapeGrid /> Drifting Grid Overlay (lightweight static pass on mobile for 60fps scroll) */}
      <div className="start-shape-grid-layer" aria-hidden="true">
        <ShapeGrid
          shape="square"
          direction={isMobile ? "none" : "diagonal"}
          lineColor="rgba(255, 255, 255, 0.14)"
          hoverColor="#ff2a42"
          hoverFillColor="#ff5c72"
          fillOpacity={0.22}
          cellSize={isMobile ? 48 : 40}
          speed={isMobile ? 0 : 0.5}
          tiltX={0}
          tiltY={0}
          rainbow={false}
          glow={isMobile ? 0 : 0.46}
          clickCascade={!isMobile}
          intro={!isMobile}
          fade={isMobile ? 0 : 0.85}
          dpr={isMobile ? 1 : undefined}
          paused={prefersReducedMotion || isMobile}
        />
      </div>

      {/* Slim Sticky Top Bar */}
      <header className="start-sticky-bar">
        <div className="container hero-container start-sticky-inner">
          <div className="start-live-pill">
            <span className="start-live-dot" aria-hidden="true" />
            <span>{brand.brandName}</span>
          </div>

          <div className="start-topbar-actions">
            <a
              href={brand.mediaKitPdf}
              download="REX-ER-KHELA-Media-Kit.pdf"
              className="scene-pill-btn start-hide-xs"
            >
              <Download size={14} aria-hidden="true" />
              <span>Media Kit</span>
            </a>
            <button type="button" className="scene-pill-btn" onClick={onPlayClick}>
              <Gamepad2 size={14} aria-hidden="true" />
              <span>Play 3D</span>
            </button>
            <button
              type="button"
              className="btn btn-primary start-top-enter-btn"
              onClick={() => onNavigate("home")}
            >
              <span>Enter Portfolio</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Single Clean Scroll-To-Expand Logo Showcase */}
      <section className="start-expand-section" aria-label="REX ER KHELA Starting Showcase">
        <ScrollExpand
          src={assetUrl("/assets/rex-logo-scroll-expand.jpg")}
          alt="REX ER KHELA Official Logo"
          scrollHint="Scroll to expand ↓"
          startWidth={isMobile ? 80 : 34}
          startHeight={isMobile ? 48 : 54}
          startRadius={26}
          endRadius={0}
          mediaZoom={isMobile ? 1.0 : 1.05}
          scrollDistance={isMobile ? 0.9 : 1.05}
          holdDistance={isMobile ? 0.2 : 0.28}
          smoothing={isMobile ? 0 : 0.1}
          overlayScrim={0.74}
          useWindowScroll
          enabled={!prefersReducedMotion}
          titleContent={
            <div className="start-frame-hero">
              <div className="start-techtext-wrap">
                <TechText
                  text={brand.brandName}
                  fontFamily='"Outfit", "Space Grotesk", sans-serif'
                  fontWeight={700}
                  fontSize={128}
                  color="#ffffff"
                  accentColor="#2ce6ff"
                  reveal={isMobile ? "off" : "letter"}
                  dashLength={4}
                  dashGap={2}
                  specks={isMobile ? 0 : 15}
                  sweep={!isMobile}
                  intro={isMobile ? "none" : "assemble"}
                  introDuration={1.15}
                  clickKick={!isMobile}
                  draggable={!isMobile}
                  guides={false}
                />
              </div>
            </div>
          }
        >
          <div className="start-expand-overlay-card">
            <div className="start-expand-logo-mini">
              <img src={brand.avatar} alt={brand.creatorName} width={72} height={72} />
            </div>

            <div className="start-expand-techtext">
              <TechText
                text={brand.brandName}
                fontFamily='"Outfit", "Space Grotesk", sans-serif'
                fontWeight={700}
                fontSize={96}
                color="#faf2e1"
                accentColor="#2ce6ff"
                reveal={isMobile ? "off" : "letter"}
                dashLength={4}
                dashGap={2}
                specks={isMobile ? 0 : 15}
                sweep={!isMobile}
                intro="none"
                clickKick={!isMobile}
                draggable={!isMobile}
                guides={false}
              />
            </div>

            <p className="start-expand-copy">
              {brand.heroHeadlineTop} {brand.heroHeadlineAccent} · {brand.creatorName} ({brand.handle}) ·{" "}
              {stats.instagram.followers.toLocaleString()} IG Followers
            </p>

            <div className="start-expand-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onNavigate("home")}
              >
                <span>Enter Portfolio</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
              <button type="button" className="btn btn-play" onClick={onPlayClick}>
                <Gamepad2 size={18} aria-hidden="true" />
                <span>{game.ctaLabel}</span>
              </button>
              <a
                href={brand.mediaKitPdf}
                download="REX-ER-KHELA-Media-Kit.pdf"
                className="btn btn-glass"
              >
                <Download size={16} aria-hidden="true" />
                <span>Media Kit PDF</span>
              </a>
            </div>

            <div className="start-quick-jumps" aria-label="Category pages">
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("home")}>
                Home
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("about")}>
                About
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("stats")}>
                Stats
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("gallery")}>
                Gallery
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("brand-work")}>
                Brand Work
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("services")}>
                Services
              </button>
              <button type="button" className="start-jump-chip" onClick={() => onNavigate("contact")}>
                Contact
              </button>
            </div>
          </div>
        </ScrollExpand>
      </section>
    </div>
  );
}
