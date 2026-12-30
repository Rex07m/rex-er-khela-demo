import { ExternalLink, Film } from "lucide-react";
import type { PointerEvent } from "react";
import type { GalleryItem } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

interface GallerySectionProps {
  items: GalleryItem[];
  prefersReducedMotion: boolean;
}

export function GallerySection({ items, prefersReducedMotion }: GallerySectionProps) {
  function handleMove(e: PointerEvent<HTMLAnchorElement>) {
    if (prefersReducedMotion || e.pointerType === "touch") return;
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `rotateX(${(-py * 10).toFixed(2)}deg) rotateY(${(px * 12).toFixed(2)}deg) translateY(-4px)`;
  }

  function handleLeave(e: PointerEvent<HTMLAnchorElement>) {
    e.currentTarget.style.transform = "";
  }

  return (
    <section id="gallery" className="page-section" aria-labelledby="gallery-heading">
      <div className="container">
        <span className="eyebrow">
          <Film size={14} aria-hidden="true" />
          Content Gallery
        </span>
        <ProximityHeading id="gallery-heading" label="Featured Reels & Formats" />
        <p className="section-subtitle">
          Tilt each card in 3D and click any piece to open the live Instagram channel.
        </p>

        <div className="gallery-grid">
          {items.map((item) => (
            <a
              key={item.id}
              href={item.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel tilt-card"
              onPointerMove={handleMove}
              onPointerLeave={handleLeave}
            >
              <div className="gallery-thumb-wrap">
                <img
                  src={item.image}
                  alt={item.title}
                  className="gallery-thumb"
                  loading="lazy"
                />
                <span className="gallery-badge">{item.format}</span>
              </div>
              <div className="gallery-body">
                <h3>{item.title}</h3>
                <p>{item.caption}</p>
                <span className="gallery-hook">{item.hook}</span>
                <span className="gallery-open-link">
                  <span>Open on Instagram</span>
                  <ExternalLink size={15} aria-hidden="true" />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
