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
  const instaLink = items[0]?.instagramUrl ?? "https://www.instagram.com/rexerkhela/";

  const accordionItems: AccordionGalleryItem[] = [
    {
      image: items[0]?.image ?? "/assets/rex-creator-optimized.jpg",
      label: items[0]?.title ?? "Bengali Gaming Storytelling Reel",
      link: items[0]?.instagramUrl ?? instaLink,
      alt: items[0]?.title ?? "Bengali Gaming Storytelling Reel",
    },
    {
      image: items[1]?.image ?? "/assets/rex-og.png",
      label: items[1]?.title ?? "Bangaliana SMP Community Lore",
      link: items[1]?.instagramUrl ?? instaLink,
      alt: items[1]?.title ?? "Bangaliana SMP Community Lore",
    },
    {
      image: "/assets/bengal-heritage-bg.jpg",
      label: "Bengal Gaming & Culture · রেক্স এর খেলা",
      link: instaLink,
      alt: "Bengal Heritage Gaming Culture",
    },
    {
      image: items[2]?.image ?? "/assets/rex-creator-optimized.jpg",
      label: items[2]?.title ?? "Gameplay-First Gear & App Showcase",
      link: items[2]?.instagramUrl ?? instaLink,
      alt: items[2]?.title ?? "Gameplay-First Gear & App Showcase",
    },
    {
      image: "/assets/rex-og.png",
      label: "Creator Arena · 3D Moon Shooter",
      link: instaLink,
      alt: "REX ER KHELA Creator Arena",
    },
  ];

  return (
    <section id="gallery" className="page-section" aria-labelledby="gallery-heading">
      <div className="container">
        <span className="eyebrow">
          <Film size={14} aria-hidden="true" />
          Content Gallery
        </span>
        <ProximityHeading id="gallery-heading" label="Featured Reels & Formats" />
        <p className="section-subtitle">
          Hover or tap panels in the Accordion Gallery to expand in full color — click any expanded panel or flip the 3D cards below for the viral hook breakdown.
        </p>

        <div className="gallery-accordion-wrap">
          <AccordionGallery
            items={accordionItems}
            defaultIndex={2}
            expandRatio={0.52}
            trigger="hover"
            overlayColor="#0b0b0c"
            accentColor="#ff2a42"
            textColor="#faf2e1"
            height={460}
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
              containerHeight="340px"
              containerWidth="100%"
              imageHeight="340px"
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
                  <span className="pillar-tag">{item.format}</span>
                  <h3 className="tc-card-title">{item.title}</h3>
                  <p className="tc-card-desc">{item.caption}</p>
                  <p className="gallery-hook">{item.hook}</p>
                  <a
                    href={item.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary tc-card-cta"
                  >
                    <span>Open on Instagram</span>
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                </div>
              }
            >
              <span className="tc-photo-scrim" aria-hidden="true" />
              <TiltedCardLayer depth={26} className="tc-front-photo-layer">
                <div className="tc-front-top">
                  <span className="gallery-badge" style={{ position: "static" }}>
                    {item.format}
                  </span>
                  <span className="tc-flip-chip">
                    <RotateCw size={12} aria-hidden="true" />
                    Flip
                  </span>
                </div>
                <div className="tc-front-bottom">
                  <h3 className="tc-card-title">{item.title}</h3>
                  <span className="tc-front-sub">{item.category} · Tap to view hook</span>
                </div>
              </TiltedCardLayer>
            </TiltedCard>
          ))}
        </div>
      </div>
    </section>
  );
}
