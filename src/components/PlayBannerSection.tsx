import { Gamepad2, Zap } from "lucide-react";
import type { SiteContent } from "../types/content";

interface PlayBannerSectionProps {
  game: SiteContent["game"];
  onPlayClick: () => void;
}

export function PlayBannerSection({ game, onPlayClick }: PlayBannerSectionProps) {
  return (
    <section className="page-section" aria-labelledby="play-banner-heading" style={{ paddingBlock: "2rem" }}>
      <div className="container">
        <div className="play-banner">
          <div>
            <span className="eyebrow">
              <Zap size={14} aria-hidden="true" />
              Interactive 3D Experience · Loads On Demand
            </span>
            <h2 id="play-banner-heading" className="section-heading" style={{ marginBottom: "0.4rem" }}>
              {game.title}
            </h2>
            <p className="section-subtitle">{game.subtitle} — zero extra download until you press Play.</p>
          </div>
          <button type="button" className="btn btn-play" onClick={onPlayClick}>
            <Gamepad2 size={22} aria-hidden="true" />
            <span>{game.ctaLabel}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
