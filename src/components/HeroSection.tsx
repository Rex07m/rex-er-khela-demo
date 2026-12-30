import {
  ArrowUpRight,
  Compass,
  Download,
  Gamepad2,
  Mail,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { PAGE_ROUTES, type PageKey } from "../lib/routes";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";
import RotatingText from "./RotatingText";
import TiltedCard, { TiltedCardLayer } from "./TiltedCard";

interface HeroSectionProps {
  content: SiteContent;
  webglActive: boolean;
  motionPaused: boolean;
  prefersReducedMotion: boolean;
  tiltStatus: "idle" | "granted" | "denied" | "unsupported";
  onToggleMotion: () => void;
  onEnableTilt: () => void;
  onBounceShapes: () => void;
  onPlayClick: () => void;
  onNavigate: (page: PageKey) => void;
}

const DIRECTORY_PAGES: PageKey[] = [
  "about",
  "stats",
  "gallery",
  "brand-work",
  "services",
  "contact",
];

export function HeroSection({
  content,
  webglActive,
  motionPaused,
  prefersReducedMotion,
  tiltStatus,
  onToggleMotion,
  onEnableTilt,
  onBounceShapes,
  onPlayClick,
  onNavigate,
}: HeroSectionProps) {
  const { brand, stats, game } = content;
  const rotatingTitles = [
    brand.heroHeadlineAccent,
    "BENGALI GAMING.",
    "VIRAL REELS.",
    "CREATOR ARENA.",
  ];

  return (
    <>
      <section id="top" className="hero-section">
        <div className="container hero-container hero-grid">
          <div className="glass-panel hero-card">
            <div className="hero-card-layout">
              <div className="hero-main-col">
                <span className="eyebrow">
                  <Sparkles size={14} aria-hidden="true" />
                  {brand.badge}
                </span>

                <h1 className="hero-title">
                  <ProximityHeading
                    as="span"
                    label={brand.heroHeadlineTop}
                    className="hero-title-static"
                    radius={145}
                    fromWeight={580}
                    toWeight={900}
                    fromColor="#faf2e1"
                    toColor="#ffffff"
                    scale={1.05}
                    lift={0.04}
                  />
                  <RotatingText
                    texts={rotatingTitles}
                    effect="slide"
                    direction="up"
                    highlight={true}
                    highlightColor="#ff2a42"
                    staggerFrom="last"
                    staggerDuration={0.025}
                    rotationInterval={2500}
                    auto={!prefersReducedMotion}
                    pauseOnHover={true}
                    mainClassName="hero-rotating-badge"
                    splitLevelClassName="hero-rotating-split"
                  />
                </h1>

                <p className="hero-bengali">
                  {brand.bengaliName} · {brand.handle}
                </p>

                <p className="hero-intro">{brand.heroIntro}</p>

                <div className="hero-actions">
                  <button type="button" className="btn btn-play" onClick={onPlayClick}>
                    <Gamepad2 size={20} aria-hidden="true" />
                    <span>{game.ctaLabel}</span>
                  </button>

                  <a
                    href={PAGE_ROUTES.contact.path}
                    className="btn btn-cyan"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate("contact");
                    }}
                  >
                    <Mail size={18} aria-hidden="true" />
                    <span>Work With Me</span>
                  </a>

                  <a
                    href={brand.mediaKitPdf}
                    download="REX-ER-KHELA-Media-Kit.pdf"
                    className="btn btn-glass"
                  >
                    <Download size={18} aria-hidden="true" />
                    <span>Download Media Kit</span>
                  </a>
                </div>

                {webglActive && (
                  <div className="scene-controls-bar" aria-label="3D background controls">
                    <span className="scene-hint-chip">
                      Grab &amp; throw floating 3D shapes
                    </span>

                    <button
                      type="button"
                      className="scene-pill-btn"
                      onClick={onBounceShapes}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>Bounce Shapes</span>
                    </button>

                    <button
                      type="button"
                      className="scene-pill-btn"
                      onClick={onToggleMotion}
                    >
                      {motionPaused ? (
                        <>
                          <Play size={14} aria-hidden="true" />
                          <span>Resume 3D</span>
                        </>
                      ) : (
                        <>
                          <Pause size={14} aria-hidden="true" />
                          <span>Pause 3D</span>
                        </>
                      )}
                    </button>

                    {tiltStatus !== "unsupported" && (
                      <button
                        type="button"
                        className="scene-pill-btn"
                        onClick={onEnableTilt}
                      >
                        <Compass size={14} aria-hidden="true" />
                        <span>
                          {tiltStatus === "granted"
                            ? "Phone Tilt Active"
                            : tiltStatus === "denied"
                              ? "Tilt Blocked"
                              : "Enable Phone Tilt"}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <aside className="hero-spotlight-panel" aria-label="Verified creator highlight metrics">
                <div className="hero-spotlight-head">
                  <img
                    src={brand.avatar}
                    alt={brand.creatorName}
                    className="hero-spotlight-avatar"
                    width={52}
                    height={52}
                  />
                  <div className="hero-spotlight-id">
                    <strong>{brand.creatorName}</strong>
                    <span>
                      {brand.brandName} · {brand.handle}
                    </span>
                  </div>
                </div>

                <div className="hero-spotlight-tag">{stats.instagram.snapshotLabel}</div>

                <div className="hero-spotlight-stats">
                  <div className="hero-stat-tile">
                    <div className="quick-stat-val">
                      {stats.instagram.followers.toLocaleString()}
                    </div>
                    <div className="quick-stat-lbl">IG Followers</div>
                  </div>
                  <div className="hero-stat-tile">
                    <div className="quick-stat-val">
                      {stats.instagram.medianViews.toLocaleString()}
                    </div>
                    <div className="quick-stat-lbl">Median Reel Views</div>
                  </div>
                  <div className="hero-stat-tile">
                    <div className="quick-stat-val">
                      {stats.youtube.totalViews.toLocaleString()}
                    </div>
                    <div className="quick-stat-lbl">YT Channel Views</div>
                  </div>
                  <div className="hero-stat-tile">
                    <div className="quick-stat-val">
                      {stats.instagram.postsCount.toLocaleString()}
                    </div>
                    <div className="quick-stat-lbl">Published Posts</div>
                  </div>
                </div>

                <div className="hero-spotlight-meta">
                  <span>{brand.languages}</span>
                  <span>{brand.primaryNiche}</span>
                </div>

                <button
                  type="button"
                  className="scene-pill-btn hero-start-return-btn"
                  onClick={() => onNavigate("start")}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Open Interactive Start Page</span>
                </button>
              </aside>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section category-directory-section" aria-labelledby="directory-heading">
        <div className="container hero-container">
          <span className="eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            Explore Categories
          </span>
          <ProximityHeading id="directory-heading" label="Dedicated Pages" />
          <p className="section-subtitle">
            Every category has its own focused page with smooth liquid transitions.
          </p>

          <div className="category-directory-grid">
            {DIRECTORY_PAGES.map((pageKey, idx) => {
              const route = PAGE_ROUTES[pageKey];
              return (
                <TiltedCard
                  key={pageKey}
                  altText={route.label}
                  captionText={`Open ${route.label}`}
                  containerHeight="186px"
                  containerWidth="100%"
                  imageHeight="186px"
                  imageWidth="100%"
                  rotateAmplitude={10}
                  scaleOnHover={1.03}
                  glare={0.44}
                  glareColor="#ff2a42"
                  shadow={0.5}
                  radius={20}
                  introDelay={idx * 55}
                  onClick={() => onNavigate(pageKey)}
                >
                  <div className="tc-dark-surface tc-portal-surface">
                    <TiltedCardLayer depth={18} className="tc-content-layer">
                      <div className="category-portal-top">
                        <span className="category-portal-path">{route.path}</span>
                        <ArrowUpRight size={17} color="#2ce6ff" aria-hidden="true" />
                      </div>
                      <h3 className="tc-card-title">{route.label}</h3>
                      <p className="tc-card-desc">{route.summary}</p>
                    </TiltedCardLayer>
                  </div>
                </TiltedCard>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
