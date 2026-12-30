import { ExternalLink, Film, RotateCw } from "lucide-react";
import type { GalleryItem } from "../types/content";
import AccordionGallery, { type AccordionGalleryItem } from "./AccordionGallery";
import { ProximityHeading } from "./ProximityHeading";
import TiltedCard, { TiltedCardLayer } from "./TiltedCard";

interface GallerySectionProps {
  items: GalleryItem[];
  prefersReducedMotion: boolean;
}

export function GallerySection({ items }: GallerySectionProps) {
  const accordionItems: AccordionGalleryItem[] = items.map((item, index) => ({
    image: item.image,
    label: `0${index + 1} · ${item.title}`,
    link: item.instagramUrl,
    alt: item.title,
  }));

  return (
    <section id="gallery" className="page-section" aria-labelledby="gallery-heading">
      <div className="container">
        <span className="eyebrow">
          <Film size={14} aria-hidden="true" />
          Content Gallery
        </span>
        <ProximityHeading id="gallery-heading" label="Featured Reels & Formats" />
        <p className="section-subtitle">
          Hover or tap panels in the Accordion Gallery to expand in full color — click any expanded panel to watch the Reel on Instagram, or flip the 3D cards below for the viral hook breakdown.
        </p>

        <div className="gallery-accordion-wrap">
          <AccordionGallery
            items={accordionItems}
            defaultIndex={0}
            expandRatio={0.5}
            trigger="hover"
            overlayColor="#0b0b0c"
            accentColor="#ff2a42"
            textColor="#faf2e1"
            height={480}
            gap={10}
            radius={18}
          />
        </div>

        <div className="gallery-grid" style={{ marginTop: "2.25rem" }}>
          {items.map((item, idx) => (
            <TiltedCard
              key={item.id}
              imageSrc={item.image}
              altText={item.title}
              captionText="Click to flip for Hook"
              containerHeight="400px"
              containerWidth="100%"
              imageHeight="400px"
              imageWidth="100%"
              rotateAmplitude={11}
              scaleOnHover={1.03}
              glare={0.48}
              glareColor="#ff5c72"
              shadow={0.55}
              radius={20}
              introDelay={idx * 70}
              backContent={
                <div className="tc-back-surface">
                  <span className="pillar-tag">0{idx + 1} · {item.format}</span>
                  <h3 className="tc-card-title">{item.title}</h3>
                  <p className="tc-card-desc">{item.caption}</p>
                  <p className="gallery-hook">{item.hook}</p>
                  <a
                    href={item.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary tc-card-cta"
                  >
                    <span>Watch Reel on Instagram</span>
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                </div>
              }
            >
              <span className="tc-photo-scrim" aria-hidden="true" />
              <TiltedCardLayer depth={26} className="tc-front-photo-layer">
                <div className="tc-front-top">
                  <span className="gallery-badge" style={{ position: "static" }}>
                    0{idx + 1} · {item.category}
                  </span>
                  <span className="tc-flip-chip">
                    <RotateCw size={12} aria-hidden="true" />
                    Flip
                  </span>
                </div>
                <div className="tc-front-bottom">
                  <h3 className="tc-card-title">{item.title}</h3>
                  <div className="tc-front-actions">
                    <span className="tc-front-sub">{item.format}</span>
                    <a
                      href={item.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tc-watch-pill"
                      aria-label={`Watch ${item.title} on Instagram`}
                    >
                      <span>Watch Reel</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </TiltedCardLayer>
            </TiltedCard>
          ))}
        </div>
      </div>
    </section>
  );
}
