import { Globe, Layers, User } from "lucide-react";
import type { SiteContent } from "../types/content";

interface AboutSectionProps {
  brand: SiteContent["brand"];
  pillars: SiteContent["pillars"];
}

export function AboutSection({ brand, pillars }: AboutSectionProps) {
  return (
    <section id="about" className="page-section" aria-labelledby="about-heading">
      <div className="container">
        <span className="eyebrow">
          <User size={14} aria-hidden="true" />
          About The Creator
        </span>
        <h2 id="about-heading" className="section-heading">
          Meet {brand.creatorName}
        </h2>
        <p className="section-subtitle">{brand.creatorStory}</p>

        <div className="about-grid">
          <article className="glass-panel creator-portrait-card">
            <img
              src={brand.avatar}
              alt={`${brand.creatorName} — ${brand.brandName}`}
              className="creator-portrait-img"
              loading="lazy"
            />
            <div className="meta-badges">
              <span className="meta-badge">{brand.primaryNiche}</span>
              <span className="meta-badge">
                <Globe size={12} style={{ display: "inline", marginRight: 4 }} aria-hidden="true" />
                {brand.languages}
              </span>
              <span className="meta-badge">{brand.region}</span>
            </div>
          </article>

          <div className="pillars-grid">
            {pillars.map((pillar) => (
              <article key={pillar.title} className="glass-panel pillar-card">
                <span className="pillar-tag">
                  <Layers size={12} style={{ display: "inline", marginRight: 6 }} aria-hidden="true" />
                  {pillar.tag}
                </span>
                <h3>{pillar.title}</h3>
                <p>{pillar.description}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
