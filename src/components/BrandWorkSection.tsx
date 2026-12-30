import { ArrowUpRight, Briefcase } from "lucide-react";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

interface BrandWorkSectionProps {
  brandWork: SiteContent["brandWork"];
}

export function BrandWorkSection({ brandWork }: BrandWorkSectionProps) {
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
          {brandWork.highlights.map((item) => {
            const isExternal = item.link.startsWith("http");
            return (
              <article key={item.partner} className="glass-panel brand-card">
                <span className="brand-role">{item.role}</span>
                <h3>{item.partner}</h3>
                <p>{item.summary}</p>
                <div style={{ marginTop: "auto", paddingTop: "0.75rem" }}>
                  <a
                    href={item.link}
                    target={isExternal ? "_blank" : undefined}
                    rel={isExternal ? "noopener noreferrer" : undefined}
                    className="btn btn-glass"
                  >
                    <span>{item.linkLabel}</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
