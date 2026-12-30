import { ArrowRight, Download, Gamepad2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { PageKey } from "../lib/routes";
import type { SiteContent } from "../types/content";
import ParticleRays from "./ParticleRays";
import ScrollExpand from "./ScrollExpand";
import TechText from "./TechText";
import "../styles/start-page.css";

interface StartPageProps {
  content: SiteContent;
  webglActive: boolean;
  prefersReducedMotion: boolean;
  onNavigate: (page: PageKey) => void;
  onPlayClick: () => void;
}

export function StartPage({
  content,
  webglActive,
  prefersReducedMotion,
  onNavigate,
  onPlayClick,
}: StartPageProps) {
  const { brand, stats, game } = content;
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className="start-page start-theme-bengal">
      {/* Bengal Heritage Full-Bleed Background (clean dark neutral scrim — zero extra radial lights) */}
      <div className="start-heritage-backdrop" aria-hidden="true">
        <img
          src="/assets/bengal-heritage-bg.jpg"
          alt=""
          className="start-heritage-img"
        />
        <div className="start-heritage-vignette" />
      </div>

      {/* SOLE Light Animation on the Starting Page: Volumetric <ParticleRays /> Spotlight */}
      {webglActive && !prefersReducedMotion && (
        <div className="start-rays-layer" aria-hidden="true">
          <ParticleRays
            color="#ff4d3d"
            particleColor="#ff9270"
            intensity={1.08}
            angle={0}
            spread={1}
            particleCount={isMobile ? 5500 : 16500}
            sparkle={1}
            rippleStrength={1}
            intro={true}
          />
        </div>
      )}

      {/* Slim Clean Top Bar */}
      <header className="start-sticky-bar">
        <div className="container hero-container start-sticky-inner">
          <div className="start-live-pill">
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

      {/* Single Clean Scroll-To-Expand Screen */}
      <section className="start-expand-section" aria-label="REX ER KHELA Starting Showcase">
        <ScrollExpand
          src="/assets/bengal-heritage-bg.jpg"
          alt="Bengal Heritage — REX ER KHELA"
          scrollHint="Scroll to expand ↓"
          startWidth={isMobile ? 84 : 48}
          startHeight={isMobile ? 54 : 60}
          startRadius={24}
          endRadius={0}
          mediaZoom={1.26}
          scrollDistance={1.05}
          holdDistance={0.28}
          smoothing={0.1}
          overlayScrim={0.72}
          useWindowScroll
          enabled={!prefersReducedMotion}
          titleContent={
            <div className="start-frame-hero">
              <div className="start-logo-emblem">
                <img
                  src={brand.avatar}
                  alt={`${brand.brandName} logo`}
                  className="start-logo-img"
                  width={92}
                  height={92}
                />
              </div>

              <div className="start-techtext-wrap">
                <TechText
                  text={brand.brandName}
                  fontFamily='"Outfit", "Space Grotesk", sans-serif'
                  fontWeight={700}
                  fontSize={132}
                  color="#ffffff"
                  accentColor="#ffb86c"
                  reveal="letter"
                  dashLength={4}
                  dashGap={2}
                  specks={15}
                  intro="assemble"
                  introDuration={1.8}
                  clickKick
                  draggable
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
                accentColor="#ffb86c"
                reveal="letter"
                dashLength={4}
                dashGap={2}
                specks={15}
                intro="none"
                clickKick
                draggable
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
