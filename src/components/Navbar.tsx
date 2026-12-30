import { Download, Gamepad2, Menu, X } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { PAGE_ROUTES, toPublicPath, type PageKey } from "../lib/routes";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

interface NavbarProps {
  brand: SiteContent["brand"];
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
  onPlayClick: () => void;
}

const NAV_KEYS: PageKey[] = [
  "start",
  "home",
  "about",
  "stats",
  "gallery",
  "brand-work",
  "services",
  "contact",
];

export function Navbar({ brand, currentPage, onNavigate, onPlayClick }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  function handleNavClick(e: MouseEvent<HTMLAnchorElement>, key: PageKey) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMenuOpen(false);
    onNavigate(key);
  }

  return (
    <>
      <header className="navbar">
        <div className="container navbar-inner">
          <a
            href={toPublicPath("home")}
            className="brand-mark"
            aria-label={`${brand.brandName} home`}
            onClick={(e) => handleNavClick(e, "home")}
          >
            <img
              src={brand.avatar}
              alt={brand.creatorName}
              className="brand-avatar"
              width={40}
              height={40}
            />
            <span className="brand-text-wrap">
              <ProximityHeading
                as="span"
                label={brand.brandName}
                className="brand-name"
                radius={85}
                fromWeight={540}
                toWeight={900}
                fromColor="#faf2e1"
                toColor="#ff5c72"
                scale={1.06}
                lift={0.03}
              />
              <span className="brand-sub">
                {brand.bengaliName} · {brand.handle}
              </span>
            </span>
          </a>

          <nav className="nav-links" aria-label="Primary page navigation">
            {NAV_KEYS.map((key) => {
              const route = PAGE_ROUTES[key];
              const isActive = currentPage === key;
              return (
                <a
                  key={key}
                  href={toPublicPath(key)}
                  className={isActive ? "is-active" : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={(e) => handleNavClick(e, key)}
                >
                  {route.label}
                </a>
              );
            })}
          </nav>

          <div className="nav-actions">
            <a
              href={brand.mediaKitPdf}
              download="REX-ER-KHELA-Media-Kit.pdf"
              className="btn btn-glass nav-cta-compact nav-mediakit-btn"
              title="Download Media Kit PDF"
            >
              <Download size={16} aria-hidden="true" />
              <span>Media Kit</span>
            </a>

            <button
              type="button"
              className="btn btn-primary nav-cta-compact"
              onClick={onPlayClick}
            >
              <Gamepad2 size={16} aria-hidden="true" />
              <span>Play</span>
            </button>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <nav id="mobile-nav-panel" className="mobile-nav-panel" aria-label="Mobile page navigation">
          {NAV_KEYS.map((key) => {
            const route = PAGE_ROUTES[key];
            const isActive = currentPage === key;
            return (
              <a
                key={key}
                href={route.path}
                className={isActive ? "is-active" : undefined}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => handleNavClick(e, key)}
              >
                {route.label}
              </a>
            );
          })}
          <a
            href={brand.mediaKitPdf}
            download="REX-ER-KHELA-Media-Kit.pdf"
            onClick={() => setMenuOpen(false)}
          >
            Download Media Kit (PDF)
          </a>
        </nav>
      )}
    </>
  );
}
