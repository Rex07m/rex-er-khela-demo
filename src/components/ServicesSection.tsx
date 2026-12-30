import { Check, Package, Sparkles } from "lucide-react";
import type { ServicePackage } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";
import TiltedCard, { TiltedCardLayer } from "./TiltedCard";

interface ServicesSectionProps {
  services: ServicePackage[];
  onSelectService: (serviceTitle: string) => void;
}

export function ServicesSection({ services, onSelectService }: ServicesSectionProps) {
  return (
    <section id="services" className="page-section" aria-labelledby="services-heading">
      <div className="container">
        <span className="eyebrow">
          <Package size={14} aria-hidden="true" />
          Services &amp; Rates
        </span>
        <ProximityHeading id="services-heading" label="Partnership Packages" />
        <p className="section-subtitle">
          Pick a standard format below or request a custom campaign brief tailored to your launch goals.
        </p>

        <div className="services-grid">
          {services.map((pkg, idx) => (
            <TiltedCard
              key={pkg.id}
              altText={pkg.title}
              showTooltip={false}
              flipOnClick={false}
              containerHeight="445px"
              containerWidth="100%"
              imageHeight="445px"
              imageWidth="100%"
              rotateAmplitude={8}
              scaleOnHover={1.03}
              glare={0.42}
              glareColor={pkg.featured ? "#ff2a42" : "#2ce6ff"}
              shadow={0.55}
              radius={22}
              introDelay={idx * 65}
            >
              <div className={`tc-dark-surface tc-service-surface${pkg.featured ? " is-featured" : ""}`}>
                <TiltedCardLayer depth={16} className="tc-content-layer">
                  {pkg.featured && (
                    <span className="eyebrow" style={{ alignSelf: "flex-start" }}>
                      <Sparkles size={13} aria-hidden="true" />
                      Most Popular
                    </span>
                  )}
                  <div>
                    <h3 className="tc-card-title" style={{ marginBottom: "0.2rem" }}>
                      {pkg.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      {pkg.tagline}
                    </p>
                  </div>
                  <div className="service-price">{pkg.priceLabel}</div>
                  <ul className="service-list">
                    {pkg.deliverables.map((line) => (
                      <li key={line}>
                        <Check
                          size={16}
                          color="#2ce6ff"
                          style={{ flexShrink: 0, marginTop: 3 }}
                          aria-hidden="true"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div style={{ marginTop: "auto" }}>
                    <button
                      type="button"
                      className={pkg.featured ? "btn btn-primary" : "btn btn-glass"}
                      style={{ width: "100%" }}
                      onClick={() => onSelectService(pkg.title)}
                    >
                      Choose {pkg.title}
                    </button>
                  </div>
                </TiltedCardLayer>
              </div>
            </TiltedCard>
          ))}
        </div>
      </div>
    </section>
  );
}
