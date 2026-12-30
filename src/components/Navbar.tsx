import { Download, Gamepad2, Menu, X } from "lucide-react";
import { useState } from "react";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

interface NavbarProps {
  brand: SiteContent["brand"];
  onPlayClick: () => void;
  onStartClick?: () => void;
}

const NAV_ITEMS = [
  { href: "#about", label: "About" },
  { href: "#stats", label: "Stats" },
  { href: "#gallery", label: "Gallery" },
  { href: "#brand-work", label: "Brand Work" },
  { href: "#services", label: "Services" },
  { href: "#contact", label: "Contact" },
];

export function Navbar({ brand, onPlayClick, onStartClick }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="navbar">
        <div className="container navbar-inner">
          <a href="#top" className="brand-mark" aria-label={`${brand.brandName} home`}>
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

          <nav className="nav-links" aria-label="Primary navigation">
            {onStartClick && (
              <button type="button" className="nav-link-btn" onClick={onStartClick}>
                Start
              </button>
            )}
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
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
        <nav id="mobile-nav-panel" className="mobile-nav-panel" aria-label="Mobile navigation">
          {onStartClick && (
            <button
              type="button"
              className="mobile-nav-btn"
              onClick={() => {
                setMenuOpen(false);
                onStartClick();
              }}
            >
              Start Page
            </button>
          )}
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
              {item.label}
            </a>
          ))}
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
