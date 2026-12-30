import { Globe, Layers, User } from "lucide-react";
import { assetUrl } from "../lib/assetUrl";
import type { SiteContent } from "../types/content";
import ProfileCard from "./ProfileCard";
import { ProximityHeading } from "./ProximityHeading";
import TiltedCard, { TiltedCardLayer } from "./TiltedCard";

interface AboutSectionProps {
  brand: SiteContent["brand"];
  pillars: SiteContent["pillars"];
  onContactClick: () => void;
}

export function AboutSection({ brand, pillars, onContactClick }: AboutSectionProps) {
  const cleanHandle = brand.handle.replace(/^@/, "");

  return (
    <section id="about" className="page-section" aria-labelledby="about-heading">
      <div className="container">
        <span className="eyebrow">
          <User size={14} aria-hidden="true" />
          About The Creator
        </span>
        <ProximityHeading id="about-heading" label={`Meet ${brand.creatorName}`} />
        <p className="section-subtitle">{brand.creatorStory}</p>

        <div className="about-grid">
          <div className="about-profile-col">
            <ProfileCard
              name={brand.creatorName}
              title={brand.brandName}
              handle={cleanHandle}
              status="Open for Collabs"
              statusColor="#2ce6ff"
              contactText="Contact"
              avatarUrl={brand.avatar}
              miniAvatarUrl={assetUrl("/assets/rex-creator-favicon.jpg")}
              holo={0.82}
              glare={0.55}
              tiltStrength={12}
              parallax={8}
              radius={16}
              enableTilt={true}
              intro={true}
              showUserInfo={true}
              enableMobileTilt={false}
              theme="dark"
              backdropColor="#191326"
              onContactClick={onContactClick}
            />

            <div className="meta-badges" style={{ marginTop: "0.9rem" }}>
              <span className="meta-badge">{brand.primaryNiche}</span>
              <span className="meta-badge">
                <Globe size={12} style={{ display: "inline", marginRight: 4 }} aria-hidden="true" />
                {brand.languages}
              </span>
              <span className="meta-badge">{brand.region}</span>
            </div>
          </div>

          <div className="pillars-grid">
            {pillars.map((pillar, idx) => (
              <TiltedCard
                key={pillar.title}
                altText={pillar.title}
                showTooltip={false}
                flipOnClick={false}
                containerHeight="192px"
                containerWidth="100%"
                imageHeight="192px"
                imageWidth="100%"
                rotateAmplitude={8}
                scaleOnHover={1.02}
                glare={0.38}
                glareColor="#2ce6ff"
                shadow={0.48}
                radius={20}
                introDelay={idx * 70}
              >
                <div className="tc-dark-surface">
                  <TiltedCardLayer depth={16} className="tc-content-layer">
                    <span className="pillar-tag">
                      <Layers size={12} style={{ display: "inline", marginRight: 6 }} aria-hidden="true" />
                      {pillar.tag}
                    </span>
                    <h3 className="tc-card-title">{pillar.title}</h3>
                    <p className="tc-card-desc">{pillar.description}</p>
                  </TiltedCardLayer>
                </div>
              </TiltedCard>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
