import { Gamepad2, Zap } from "lucide-react";
import type { SiteContent } from "../types/content";
import { CursorWave } from "./CursorWave";
import { ProximityHeading } from "./ProximityHeading";

interface PlayBannerSectionProps {
  game: SiteContent["game"];
  waveDisabled?: boolean;
  onPlayClick: () => void;
}

export function PlayBannerSection({ game, waveDisabled = false, onPlayClick }: PlayBannerSectionProps) {
  return (
    <section className="page-section" aria-labelledby="play-banner-heading" style={{ paddingBlock: "2rem" }}>
      <div className="container">
        <div className="play-banner">
          <CursorWave
            variant="banner"
            spacing={30}
            disabled={waveDisabled}
            className="play-banner-wave"
          />
          <div className="play-banner-copy">
            <span className="eyebrow">
              <Zap size={14} aria-hidden="true" />
              Interactive 3D Experience · Loads On Demand
            </span>
            <ProximityHeading
              id="play-banner-heading"
              label={game.title}
              style={{ marginBottom: "0.4rem" }}
            />
            <p className="section-subtitle">{game.subtitle} — zero extra download until you press Play.</p>
          </div>
          <button type="button" className="btn btn-play play-banner-cta" onClick={onPlayClick}>
            <Gamepad2 size={22} aria-hidden="true" />
            <span>{game.ctaLabel}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
