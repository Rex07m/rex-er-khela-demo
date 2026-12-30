import { Check, Package, Sparkles } from "lucide-react";
import type { ServicePackage } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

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
          {services.map((pkg) => (
            <article
              key={pkg.id}
              className={`glass-panel service-card ${pkg.featured ? "is-featured" : ""}`}
            >
              {pkg.featured && (
                <span className="eyebrow" style={{ alignSelf: "flex-start" }}>
                  <Sparkles size={13} aria-hidden="true" />
                  Most Popular
                </span>
              )}
              <div>
                <h3 style={{ margin: "0 0 0.25rem", fontFamily: "var(--font-display)", fontSize: "1.3rem", color: "var(--accent-cream)" }}>
                  {pkg.title}
                </h3>
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-muted)" }}>
                  {pkg.tagline}
                </p>
              </div>
              <div className="service-price">{pkg.priceLabel}</div>
              <ul className="service-list">
                {pkg.deliverables.map((line) => (
                  <li key={line}>
                    <Check size={16} color="#2ce6ff" style={{ flexShrink: 0, marginTop: 3 }} aria-hidden="true" />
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
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
