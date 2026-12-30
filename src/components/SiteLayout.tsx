import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Gamepad2, Menu, X } from "lucide-react";
import { usePortfolioData } from "@/lib/PortfolioContext";
import { ScrollProgressBar } from "./MotionPrimitives";
import "@/styles/layout.css";

const NAV_ITEMS = [
  { label: "Home", to: "/" },
  { label: "Media Kit", to: "/media-kit" },
  { label: "Portfolio", to: "/portfolio" },
  { label: "Partnerships", to: "/partnerships" },
  { label: "3D Shooter", to: "/arcade" },
  { label: "Client Portal", to: "/account" },
];

export function SiteLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data } = usePortfolioData();

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  const brandName = data?.profile.brandName ?? "REX ER KHELA";
  const creatorName = data?.profile.creatorName ?? "Pritam Das";
  const igUrl = data?.profile.instagramUrl ?? "https://www.instagram.com/rexerkhela/";
  const ytUrl = data?.profile.youtubeUrl ?? "https://www.youtube.com/@rexerkhela";
  const dcUrl = data?.profile.discordUrl ?? "https://discord.gg/banglagamers";

  return (
    <div className="flex min-h-screen flex-col">
      <ScrollProgressBar />

      {/* Floating Cream-Red-Black Glass Header Dock (NO Admin Links Exposed!) */}
      <header className="no-print site-header-wrap">
        <div className="site-header-pill">
          <Link
            to="/"
            className="brand-link flex items-center gap-3"
            aria-label={`${brandName} Home`}
          >
            <img
              src="/assets/rex-creator-favicon.jpg"
              alt={brandName}
              width={42}
              height={42}
              className="brand-avatar-3d"
            />
            <div className="leading-tight">
              <span className="font-display block text-sm font-bold tracking-tight text-[var(--bg-cream)]">
                REX ER <span className="text-[var(--accent-red-text)]">KHELA</span>
              </span>
              <span className="font-bengali block text-[11px] font-medium text-[var(--text-muted)]">
                রেক্স এর খেলা · @rexerkhela
              </span>
            </div>
          </Link>

          <nav className="nav-pill-group" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const active =
                item.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.to) ||
                    (item.to === "/portfolio" && location.pathname === "/work");
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`nav-pill-link ${active ? "is-active" : ""}`}
                >
                  {active && (
                    <motion.span
                      layoutId="rex-nav-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="nav-pill-active-bg"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {item.to === "/arcade" && <Gamepad2 className="h-3.5 w-3.5" />}
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Link to="/partnerships#inquiry" className="btn-3d-cream !min-h-10 !px-5 !text-xs">
              Choose a Plan <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-elevated)] text-[var(--bg-cream)] lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Rounded Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              aria-label="Mobile Navigation"
              className="mobile-drawer px-4 py-4 lg:hidden"
            >
              <div className="flex flex-col gap-2">
                {NAV_ITEMS.map((item) => {
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`font-display rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                        active
                          ? "bg-[var(--accent-red)] text-[#faf2e1]"
                          : "bg-[var(--bg-elevated)]/70 text-[var(--text-body)]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <Link to="/partnerships#inquiry" className="btn-3d-cream mt-1 w-full">
                  Choose or Custom Plan <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">{children}</main>

      {/* Public Footer (Zero Admin Links Exposed) */}
      <footer className="no-print site-footer-card mt-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <img
                src="/assets/rex-creator-favicon.jpg"
                alt={brandName}
                width={38}
                height={38}
                className="brand-avatar-3d"
              />
              <div>
                <span className="font-display block text-lg font-bold text-[var(--bg-cream)]">
                  REX ER <span className="text-[var(--accent-red-text)]">KHELA</span>
                </span>
                <span className="font-bengali text-xs text-[var(--text-muted)]">
                  রেক্স এর খেলা · বাংলা গেমিং ও ক্রিয়েটর ব্র্যান্ড
                </span>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm text-[var(--text-body)]">
              {data?.profile.tagline ?? "Good games. Great stories."} Official Bengali gaming creator
              brand, Instagram Reels portfolio, 3D blaster arena, and custom brand partnerships for{" "}
              {creatorName}.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <a href={igUrl} target="_blank" rel="noreferrer" className="footer-social-pill">
                Instagram ↗
              </a>
              <a href={ytUrl} target="_blank" rel="noreferrer" className="footer-social-pill">
                YouTube ↗
              </a>
              <a href={dcUrl} target="_blank" rel="noreferrer" className="footer-social-pill">
                Discord · Bangla Gamers ↗
              </a>
            </div>
          </div>

          <div>
            <h3 className="font-mono-tech text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
              Pages
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-body)]">
              <li>
                <Link to="/" className="hover:text-[var(--bg-cream)]">
                  Creator Home
                </Link>
              </li>
              <li>
                <Link to="/media-kit" className="hover:text-[var(--bg-cream)]">
                  Instagram Media Kit
                </Link>
              </li>
              <li>
                <Link to="/portfolio" className="hover:text-[var(--bg-cream)]">
                  Reels & Portfolio
                </Link>
              </li>
              <li>
                <Link to="/arcade" className="hover:text-[var(--bg-cream)]">
                  3D Face Shooter Game
                </Link>
              </li>
              <li>
                <Link to="/partnerships" className="hover:text-[var(--bg-cream)]">
                  Choose & Custom Plan
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-mono-tech text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
              Brand Contact
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-body)]">
              <li>
                <Link to="/account" className="hover:text-[var(--bg-cream)]">
                  Client Portal
                </Link>
              </li>
              <li>
                <Link to="/partnerships#inquiry" className="hover:text-[var(--bg-cream)]">
                  Request Custom Plan
                </Link>
              </li>
              <li>
                <a
                  href={`mailto:${data?.profile.contactEmail ?? "jogajog.rexerkhela@gmail.com"}`}
                  className="text-[var(--bg-cream)] underline"
                >
                  {data?.profile.contactEmail ?? "jogajog.rexerkhela@gmail.com"}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[var(--border-glass)] px-5 py-5 sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
            <span>
              © {new Date().getFullYear()} {creatorName} · {brandName}. All rights reserved.
            </span>
            <span className="font-mono-tech text-[11px]">
              BENGALI CREAM · CRIMSON · OBSIDIAN EDITION
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
