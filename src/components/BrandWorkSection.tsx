import { ArrowUpRight, Briefcase, RotateCw } from "lucide-react";
import { PAGE_ROUTES, type PageKey } from "../lib/routes";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";
import TiltedCard, { TiltedCardLayer } from "./TiltedCard";

interface BrandWorkSectionProps {
  brandWork: SiteContent["brandWork"];
  onNavigate: (page: PageKey) => void;
}

export function BrandWorkSection({ brandWork, onNavigate }: BrandWorkSectionProps) {
  return (
    <section id="brand-work" className="page-section" aria-labelledby="work-heading">
      <div className="container">
        <span className="eyebrow">
          <Briefcase size={14} aria-hidden="true" />
          Brand Work &amp; Community
        </span>
        <ProximityHeading id="work-heading" label="Collaboration Blueprints" />
        <p className="section-subtitle">{brandWork.intro}</p>

        <div className="cards-grid-3">
          {brandWork.highlights.map((item, idx) => {
            const isExternal = item.link.startsWith("http");
            const internalKey = item.link.replace(/^#/, "") as PageKey;
            const internalRoute =
              !isExternal && internalKey in PAGE_ROUTES ? PAGE_ROUTES[internalKey] : null;

            const actionLink = internalRoute ? (
              <a
                href={internalRoute.path}
                className="btn btn-glass"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(internalRoute.key);
                }}
              >
                <span>{item.linkLabel}</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            ) : (
              <a
                href={item.link}
                target={isExternal ? "_blank" : undefined}
                rel={isExternal ? "noopener noreferrer" : undefined}
                className="btn btn-glass"
              >
                <span>{item.linkLabel}</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            );

            return (
              <TiltedCard
                key={item.partner}
                altText={item.partner}
                captionText="Click to flip blueprint"
                containerHeight="315px"
                containerWidth="100%"
                imageHeight="315px"
                imageWidth="100%"
                rotateAmplitude={10}
                scaleOnHover={1.03}
                glare={0.44}
                glareColor="#ff5c72"
                shadow={0.55}
                radius={20}
                introDelay={idx * 70}
                backContent={
                  <div className="tc-back-surface">
                    <span className="brand-role">Delivery Standard</span>
                    <h3 className="tc-card-title">{item.partner}</h3>
                    <p className="tc-card-desc">
                      Native Bengali gameplay storytelling, transparent 7-day manual Insights proof, and zero fake promises.
                    </p>
                    <div style={{ marginTop: "auto" }}>{actionLink}</div>
                  </div>
                }
              >
                <div className="tc-dark-surface">
                  <TiltedCardLayer depth={18} className="tc-content-layer">
                    <div className="tc-front-top">
                      <span className="brand-role">{item.role}</span>
                      <span className="tc-flip-chip">
                        <RotateCw size={12} aria-hidden="true" />
                        Flip
                      </span>
                    </div>
                    <h3 className="tc-card-title">{item.partner}</h3>
                    <p className="tc-card-desc">{item.summary}</p>
                    <div style={{ marginTop: "auto", paddingTop: "0.5rem" }}>{actionLink}</div>
                  </TiltedCardLayer>
                </div>
              </TiltedCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}
