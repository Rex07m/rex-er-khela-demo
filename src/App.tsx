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
import { PageNavFooter } from "./components/PageNavFooter";
import { PlayBannerSection } from "./components/PlayBannerSection";
import { ServicesSection } from "./components/ServicesSection";
import { SiteMusicPlayer } from "./components/SiteMusicPlayer";
import { StartPage } from "./components/StartPage";
import { StatsSection } from "./components/StatsSection";
import { detectDeviceCapabilities } from "./lib/deviceCaps";
import { loadContent } from "./lib/loadContent";
import { PAGE_ROUTES, resolvePageFromLocation, toPublicPath, type PageKey } from "./lib/routes";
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
  const [currentPage, setCurrentPage] = useState<PageKey>(() =>
    typeof window !== "undefined" ? resolvePageFromLocation(window.location) : "start",
  );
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

  // Keep browser document title in sync with the active page
  useEffect(() => {
    document.title = PAGE_ROUTES[currentPage].docTitle;
  }, [currentPage]);

  // Sync Browser Back / Forward buttons cleanly with multi-page routes
  useEffect(() => {
    const onPopState = () => {
      const next = resolvePageFromLocation(window.location);
      setCurrentPage(next);
      window.setTimeout(() => {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(0, { immediate: true });
        } else {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
        ScrollTrigger.refresh();
      }, 30);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Lenis smooth scrolling synced with GSAP ScrollTrigger (desktop only — mobile uses native inertial scrolling!)
  useEffect(() => {
    if (caps.prefersReducedMotion || caps.isCoarsePointer) return;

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
  }, [caps.prefersReducedMotion, caps.isCoarsePointer]);

  const showPortfolioBackdrop = currentPage !== "start";
  const useHero3DBackdrop = showPortfolioBackdrop && caps.webglSupported && !caps.isCoarsePointer;

  // Mount interactive Three.js + Rapier 3D hero scene on desktop Portfolio pages (mobile uses fast CSS backdrop for 60fps scrolling!)
  useEffect(() => {
    if (!useHero3DBackdrop || !canvasRef.current || !content) return;

    const manager = new HeroSceneManager(canvasRef.current, caps);
    sceneRef.current = manager;

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
  }, [caps, content, useHero3DBackdrop]);

  function resetScrollToTop() {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    ScrollTrigger.refresh();
  }

  function navigateTo(nextPage: PageKey, options?: { skipTransition?: boolean }) {
    if (nextPage === currentPage) {
      resetScrollToTop();
      return;
    }

    const fromRoute = PAGE_ROUTES[currentPage];
    const toRoute = PAGE_ROUTES[nextPage];

    const commitPage = () => {
      setCurrentPage(nextPage);
      const nextUrl = toPublicPath(nextPage);
      if (window.location.pathname !== nextUrl || window.location.hash) {
        window.history.pushState({ page: nextPage }, "", nextUrl);
      }
      window.setTimeout(resetScrollToTop, 40);
    };

    if (
      options?.skipTransition ||
      caps.prefersReducedMotion ||
      caps.isCoarsePointer ||
      !caps.webglSupported ||
      transitionReq
    ) {
      commitPage();
      return;
    }

    transitionIdRef.current += 1;
    setTransitionReq({
      id: transitionIdRef.current,
      fromTitle: fromRoute.transitionTitle,
      toTitle: toRoute.transitionTitle,
      fromImage: fromRoute.transitionImage,
      toImage: toRoute.transitionImage,
      fromBg: fromRoute.transitionBg,
      toBg: toRoute.transitionBg,
      onMidpoint: commitPage,
    });
  }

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
    // On mobile/touch devices, request native Fullscreen + Landscape Orientation lock right inside the user click gesture!
    const isMobileDevice = caps.isCoarsePointer || window.innerWidth <= 920;
    if (isMobileDevice && typeof document !== "undefined") {
      try {
        const lockLandscape = () => {
          const orient = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          orient?.lock?.("landscape")?.catch(() => {});
        };
        const fsReq = document.documentElement.requestFullscreen?.();
        if (fsReq && typeof fsReq.then === "function") {
          fsReq.then(lockLandscape).catch(lockLandscape);
        } else {
          lockLandscape();
        }
      } catch {
        // Fallback CSS auto-rotate handles browsers without orientation.lock
      }
    }
  }

  function handleExitArena() {
    setPlayOpen(false);
    sceneRef.current?.setPaused(motionPaused);
    try {
      screen.orientation?.unlock?.();
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen/orientation unlock guards
    }
  }

  function handleWorkWithMeFromArena() {
    handleExitArena();
    navigateTo("contact");
  }

  function handleSelectService(serviceTitle: string) {
    setSelectedPackage(serviceTitle);
    navigateTo("contact");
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

  function renderCategoryPage() {
    if (!content) return null;
    switch (currentPage) {
      case "home":
        return (
          <>
            <HeroSection
              content={content}
              webglActive={useHero3DBackdrop}
              motionPaused={motionPaused}
              prefersReducedMotion={caps.prefersReducedMotion}
              tiltStatus={tiltStatus}
              onToggleMotion={handleToggleMotion}
              onEnableTilt={() => void handleEnableTilt()}
              onBounceShapes={handleBounceShapes}
              onPlayClick={handleOpenArena}
              onNavigate={navigateTo}
            />
            <PlayBannerSection
              game={content.game}
              waveDisabled={playOpen || caps.prefersReducedMotion || caps.isCoarsePointer}
              onPlayClick={handleOpenArena}
            />
          </>
        );
      case "about":
        return (
          <AboutSection
            brand={content.brand}
            pillars={content.pillars}
            onContactClick={() => navigateTo("contact")}
          />
        );
      case "stats":
        return (
          <StatsSection
            stats={content.stats}
            prefersReducedMotion={caps.prefersReducedMotion}
          />
        );
      case "gallery":
        return (
          <>
            <GallerySection
              items={content.gallery}
              prefersReducedMotion={caps.prefersReducedMotion}
            />
            <PlayBannerSection
              game={content.game}
              waveDisabled={playOpen || caps.prefersReducedMotion || caps.isCoarsePointer}
              onPlayClick={handleOpenArena}
            />
          </>
        );
      case "brand-work":
        return (
          <BrandWorkSection
            brandWork={content.brandWork}
            onNavigate={navigateTo}
          />
        );
      case "services":
        return (
          <ServicesSection
            services={content.services}
            onSelectService={handleSelectService}
          />
        );
      case "contact":
        return (
          <ContactSection
            brand={content.brand}
            contact={content.contact}
            services={content.services}
            selectedPackage={selectedPackage}
          />
        );
      default:
        return null;
    }
  }

  return (
    <>
      <GyroPigmentCursor disabled={playOpen || caps.prefersReducedMotion} />
      <SiteMusicPlayer suspended={playOpen} />

      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {currentPage !== "start" &&
        (useHero3DBackdrop ? (
          <div className="scene-backdrop" aria-hidden="true">
            <canvas ref={canvasRef} className="scene-canvas" />
          </div>
        ) : (
          <div className="scene-fallback" aria-hidden="true" />
        ))}

      {currentPage !== "start" && !caps.isCoarsePointer && (
        <CursorWave
          variant="ambient"
          spacing={52}
          disabled={playOpen || caps.prefersReducedMotion}
          className="rex-cursor-wave-ambient"
        />
      )}

      <div className="site-shell">
        {currentPage === "start" ? (
          <main id="main-content">
            <StartPage
              content={content}
              prefersReducedMotion={caps.prefersReducedMotion}
              onNavigate={navigateTo}
              onPlayClick={handleOpenArena}
            />
          </main>
        ) : (
          <>
            <Navbar
              brand={content.brand}
              currentPage={currentPage}
              onNavigate={navigateTo}
              onPlayClick={handleOpenArena}
            />

            <main id="main-content" className="page-main-shell">
              {renderCategoryPage()}
              <PageNavFooter
                currentPage={currentPage}
                onNavigate={navigateTo}
                onPlayClick={handleOpenArena}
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
