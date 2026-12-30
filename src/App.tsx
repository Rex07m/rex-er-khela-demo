import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { AboutSection } from "./components/AboutSection";
import { BrandWorkSection } from "./components/BrandWorkSection";
import { ContactSection } from "./components/ContactSection";
import { CursorWave } from "./components/CursorWave";
import { GallerySection } from "./components/GallerySection";
import { GyroPigmentCursor } from "./components/GyroPigmentCursor";
import { HeroSection } from "./components/HeroSection";
import {
  LiquidPageTransition,
  type PageTransitionRequest,
} from "./components/LiquidPageTransition";
import { Navbar } from "./components/Navbar";
import { PlayBannerSection } from "./components/PlayBannerSection";
import { ServicesSection } from "./components/ServicesSection";
import { StartPage } from "./components/StartPage";
import { StatsSection } from "./components/StatsSection";
import { detectDeviceCapabilities } from "./lib/deviceCaps";
import { loadContent } from "./lib/loadContent";
import { HeroSceneManager } from "./scene/HeroSceneManager";
import type { SiteContent } from "./types/content";

const GameOverlay = lazy(() => import("./game/GameOverlay"));

gsap.registerPlugin(ScrollTrigger);

export function App() {
  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const [content, setContent] = useState<SiteContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [motionPaused, setMotionPaused] = useState<boolean>(caps.prefersReducedMotion);
  const [tiltStatus, setTiltStatus] = useState<"idle" | "granted" | "denied" | "unsupported">(
    caps.supportsDeviceOrientation ? "idle" : "unsupported",
  );
  const [playOpen, setPlayOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState("");
  const [pageView, setPageView] = useState<"start" | "portfolio">(() => {
    if (typeof window !== "undefined") {
      const hash = window.location.hash.replace(/^#/, "");
      if (["top", "about", "stats", "gallery", "brand-work", "services", "contact"].includes(hash)) {
        return "portfolio";
      }
    }
    return "start";
  });
  const [transitionReq, setTransitionReq] = useState<PageTransitionRequest | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<HeroSceneManager | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const transitionIdRef = useRef(1);

  useEffect(() => {
    let active = true;
    loadContent()
      .then((data) => {
        if (active) setContent(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load site content.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Lenis smooth scrolling synced with GSAP ScrollTrigger (skipped under reduced motion)
  useEffect(() => {
    if (caps.prefersReducedMotion) return;

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);
    let rafId = 0;
    const tick = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      lenisRef.current = null;
      lenis.destroy();
    };
  }, [caps.prefersReducedMotion]);

  // Mount interactive Three.js + Rapier 3D hero scene (falls back gracefully if no WebGL)
  useEffect(() => {
    if (!caps.webglSupported || !canvasRef.current || !content) return;

    const manager = new HeroSceneManager(canvasRef.current, caps);
    sceneRef.current = manager;

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
  }, [caps, content]);

  function handleToggleMotion() {
    setMotionPaused((prev) => {
      const next = !prev;
      sceneRef.current?.setPaused(next);
      return next;
    });
  }

  async function handleEnableTilt() {
    if (!sceneRef.current) return;
    const res = await sceneRef.current.enablePhoneTilt();
    setTiltStatus(res);
  }

  function handleBounceShapes() {
    sceneRef.current?.bounceShapes();
  }

  function handleOpenArena() {
    sceneRef.current?.setPaused(true);
    setPlayOpen(true);
  }

  function handleExitArena() {
    setPlayOpen(false);
    sceneRef.current?.setPaused(motionPaused);
  }

  function handleWorkWithMeFromArena() {
    handleExitArena();
    setPageView("portfolio");
    window.setTimeout(() => {
      const contactEl = document.getElementById("contact");
      contactEl?.scrollIntoView({ behavior: caps.prefersReducedMotion ? "auto" : "smooth" });
    }, 80);
  }

  function triggerPageTransition(params: Omit<PageTransitionRequest, "id">) {
    if (caps.prefersReducedMotion || !caps.webglSupported || transitionReq) {
      params.onMidpoint();
      return;
    }
    transitionIdRef.current += 1;
    setTransitionReq({ id: transitionIdRef.current, ...params });
  }

  function handleEnterPortfolio(sectionId?: string) {
    const labelMap: Record<string, string> = {
      about: "ABOUT REX",
      stats: "STATS KIT",
      gallery: "GALLERY",
      "brand-work": "BRAND WORK",
      services: "PACKAGES",
      contact: "CONTACT",
    };

    const doSwap = () => {
      setPageView("portfolio");
      window.setTimeout(() => {
        if (sectionId) {
          const targetEl = document.getElementById(sectionId);
          if (targetEl) {
            if (lenisRef.current) {
              lenisRef.current.scrollTo(targetEl, { immediate: true });
            } else {
              targetEl.scrollIntoView({ behavior: "auto" });
            }
          }
        } else {
          if (lenisRef.current) {
            lenisRef.current.scrollTo(0, { immediate: true });
          } else {
            window.scrollTo({ top: 0, behavior: "auto" });
          }
        }
        ScrollTrigger.refresh();
      }, 45);
    };

    triggerPageTransition({
      fromTitle: "REX PLAYGROUND",
      toTitle: sectionId ? (labelMap[sectionId] ?? "PORTFOLIO") : "PORTFOLIO",
      fromImage: content?.brand.avatar ?? "/assets/rex-creator-optimized.jpg",
      toImage: "/assets/rex-og.png",
      fromBg: "#0d0814",
      toBg: "#16070d",
      onMidpoint: doSwap,
    });
  }

  function handleOpenStartPage() {
    const doSwap = () => {
      setPageView("start");
      if (window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      window.setTimeout(() => {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(0, { immediate: true });
        } else {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
        ScrollTrigger.refresh();
      }, 45);
    };

    triggerPageTransition({
      fromTitle: "PORTFOLIO",
      toTitle: "REX PLAYGROUND",
      fromImage: "/assets/rex-og.png",
      toImage: content?.brand.avatar ?? "/assets/rex-creator-optimized.jpg",
      fromBg: "#16070d",
      toBg: "#0d0814",
      onMidpoint: doSwap,
    });
  }

  function handleScrollToContact() {
    const contactEl = document.getElementById("contact");
    contactEl?.scrollIntoView({ behavior: caps.prefersReducedMotion ? "auto" : "smooth" });
  }

  function handleSelectService(serviceTitle: string) {
    setSelectedPackage(serviceTitle);
    handleScrollToContact();
  }

  if (error) {
    return (
      <main className="container" style={{ paddingBlock: "4rem" }}>
        <div className="glass-panel" style={{ padding: "2rem" }}>
          <h1>Unable to load site content</h1>
          <p>{error}</p>
        </div>
      </main>
    );
  }

  if (!content) {
    return (
      <main className="container" style={{ paddingBlock: "5rem", textAlign: "center" }}>
        <p style={{ color: "var(--text-secondary)", fontFamily: "var(--font-mono)" }}>
          Loading REX ER KHELA media kit...
        </p>
      </main>
    );
  }

  return (
    <>
      <GyroPigmentCursor disabled={playOpen || caps.prefersReducedMotion} />

      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {caps.webglSupported ? (
        <div className="scene-backdrop" aria-hidden="true">
          <canvas ref={canvasRef} className="scene-canvas" />
        </div>
      ) : (
        <div className="scene-fallback" aria-hidden="true" />
      )}

      <CursorWave
        variant="ambient"
        spacing={52}
        disabled={playOpen || caps.prefersReducedMotion}
        className="rex-cursor-wave-ambient"
      />

      <div className="site-shell">
        {pageView === "start" ? (
          <main id="main-content">
            <StartPage
              content={content}
              webglActive={caps.webglSupported}
              prefersReducedMotion={caps.prefersReducedMotion}
              onEnterPortfolio={handleEnterPortfolio}
              onPlayClick={handleOpenArena}
              onBounceShapes={handleBounceShapes}
            />
          </main>
        ) : (
          <>
            <Navbar
              brand={content.brand}
              onPlayClick={handleOpenArena}
              onStartClick={handleOpenStartPage}
            />

            <main id="main-content">
              <HeroSection
                content={content}
                webglActive={caps.webglSupported}
                motionPaused={motionPaused}
                prefersReducedMotion={caps.prefersReducedMotion}
                tiltStatus={tiltStatus}
                onToggleMotion={handleToggleMotion}
                onEnableTilt={() => void handleEnableTilt()}
                onBounceShapes={handleBounceShapes}
                onPlayClick={handleOpenArena}
                onOpenStartPage={handleOpenStartPage}
              />

              <AboutSection
                brand={content.brand}
                pillars={content.pillars}
                onContactClick={handleScrollToContact}
              />

              <StatsSection
                stats={content.stats}
                prefersReducedMotion={caps.prefersReducedMotion}
              />

              <GallerySection
                items={content.gallery}
                prefersReducedMotion={caps.prefersReducedMotion}
              />

              <BrandWorkSection brandWork={content.brandWork} />

              <ServicesSection
                services={content.services}
                onSelectService={handleSelectService}
              />

              <PlayBannerSection
                game={content.game}
                waveDisabled={playOpen || caps.prefersReducedMotion}
                onPlayClick={handleOpenArena}
              />

              <ContactSection
                brand={content.brand}
                contact={content.contact}
                services={content.services}
                selectedPackage={selectedPackage}
              />
            </main>

            <footer className="site-footer">
              <div className="container footer-inner">
                <span>
                  © {new Date().getFullYear()} {content.brand.brandName} ({content.brand.creatorName}) ·{" "}
                  {content.brand.handle}
                </span>
                <span>All copy &amp; stats powered by content.json</span>
              </div>
            </footer>
          </>
        )}
      </div>

      {transitionReq ? (
        <LiquidPageTransition
          key={transitionReq.id}
          request={transitionReq}
          onComplete={() => setTransitionReq(null)}
        />
      ) : null}

      {playOpen ? (
        <Suspense
          fallback={
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 100,
                display: "grid",
                placeItems: "center",
                background: "rgba(7, 6, 13, 0.92)",
                color: "var(--accent-cream)",
                fontFamily: "var(--font-mono)",
              }}
            >
              Launching Creator Arena...
            </div>
          }
        >
          <GameOverlay
            prefersReducedMotion={caps.prefersReducedMotion}
            webglSupported={caps.webglSupported}
            instagramUrl={content.brand.socials.instagram}
            onExit={handleExitArena}
            onWorkWithMe={handleWorkWithMeFromArena}
          />
        </Suspense>
      ) : null}
    </>
  );
}
export default App;
