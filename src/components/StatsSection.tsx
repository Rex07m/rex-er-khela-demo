import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BarChart3, ExternalLink, Youtube } from "lucide-react";
import { useEffect, useRef } from "react";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

gsap.registerPlugin(ScrollTrigger);

interface StatsSectionProps {
  stats: SiteContent["stats"];
  prefersReducedMotion: boolean;
}

export function StatsSection({ stats, prefersReducedMotion }: StatsSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root || prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const counters = root.querySelectorAll<HTMLElement>("[data-count-target]");
      counters.forEach((el) => {
        const target = Number(el.dataset.countTarget || "0");
        const suffix = el.dataset.countSuffix || "";
        const obj = { val: 0 };
        gsap.to(obj, {
          val: target,
          duration: 1.35,
          ease: "power2.out",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true,
          },
          onUpdate: () => {
            el.textContent = `${Math.round(obj.val).toLocaleString()}${suffix}`;
          },
        });
      });

      const bars = root.querySelectorAll<HTMLElement>("[data-bar-fill]");
      bars.forEach((bar) => {
        gsap.fromTo(
          bar,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 1.1,
            ease: "power3.out",
            scrollTrigger: {
              trigger: bar,
              start: "top 90%",
              once: true,
            },
          },
        );
      });
    }, root);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  const ig = stats.instagram;
  const yt = stats.youtube;

  const kpis: Array<{ label: string; value: number | null; suffix?: string; sub: string }> = [
    {
      label: "Instagram Followers",
      value: ig.followers,
      sub: "Verified audience on @rexerkhela",
    },
    {
      label: "Median Reel Views",
      value: ig.medianViews,
      sub: "Consistent per-post baseline",
    },
    {
      label: "Published Posts",
      value: ig.postsCount,
      sub: "Short-form Reels & story drops",
    },
  ];

  if (ig.reach !== null) {
    kpis.push({ label: "Account Reach", value: ig.reach, sub: "Instagram Insights snapshot" });
  }
  if (ig.saves !== null) {
    kpis.push({ label: "Total Saves", value: ig.saves, sub: "High-intent bookmarks" });
  }
  if (ig.engagementRatePct !== null) {
    kpis.push({
      label: "Engagement Rate",
      value: ig.engagementRatePct,
      suffix: "%",
      sub: "Verified Insights rate",
    });
  }

  return (
    <section id="stats" ref={sectionRef} className="page-section" aria-labelledby="stats-heading">
      <div className="container">
        <div className="stats-header-row">
          <div>
            <span className="eyebrow">
              <BarChart3 size={14} aria-hidden="true" />
              Audience Stats
            </span>
            <ProximityHeading id="stats-heading" label="Real Verified Numbers" />
            <p className="section-subtitle">{ig.note}</p>
          </div>
          <span className="snapshot-pill">{ig.snapshotLabel}</span>
        </div>

        <div className="kpi-grid">
          {kpis.map((kpi) => (
            <article key={kpi.label} className="glass-panel kpi-card">
              <div className="kpi-label">{kpi.label}</div>
              <div
                className="kpi-value"
                data-count-target={kpi.value ?? 0}
                data-count-suffix={kpi.suffix ?? ""}
              >
                {kpi.value !== null ? `${kpi.value.toLocaleString()}${kpi.suffix ?? ""}` : "—"}
              </div>
              <div className="kpi-sub">{kpi.sub}</div>
            </article>
          ))}
        </div>

        <div className="charts-grid">
          <article className="glass-panel chart-card">
            <h3>Content Format Mix</h3>
            <p className="chart-note">
              Peak posting window: {stats.demographics.peakHours}
            </p>
            {stats.formatMix.map((row) => (
              <div key={row.label} className="bar-row">
                <div className="bar-meta">
                  <span>{row.label}</span>
                  <strong>{row.pct}%</strong>
                </div>
                <div className="bar-track" role="img" aria-label={`${row.label}: ${row.pct} percent`}>
                  <div
                    className="bar-fill"
                    data-bar-fill=""
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </article>

          <article className="glass-panel chart-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
              <h3 style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                <Youtube size={20} color="#ff2a42" aria-hidden="true" />
                YouTube Cross-Platform
              </h3>
              <a
                href={yt.url}
                target="_blank"
                rel="noopener noreferrer"
                className="scene-pill-btn"
              >
                <span>Open</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
            <p className="chart-note">{yt.snapshotLabel}</p>

            <div className="yt-stats-row">
              <div className="yt-mini">
                <strong data-count-target={yt.subscribers}>
                  {yt.subscribers.toLocaleString()}
                </strong>
                <span>Subscribers</span>
              </div>
              <div className="yt-mini">
                <strong data-count-target={yt.totalViews}>
                  {yt.totalViews.toLocaleString()}
                </strong>
                <span>Total Views</span>
              </div>
              <div className="yt-mini">
                <strong data-count-target={yt.videosCount}>
                  {yt.videosCount.toLocaleString()}
                </strong>
                <span>Videos</span>
              </div>
            </div>

            <p className="chart-note" style={{ marginTop: "1rem", marginBottom: 0 }}>
              {stats.demographics.note}
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
