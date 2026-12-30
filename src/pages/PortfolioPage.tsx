import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  ExternalLink,
  Heart,
  Radio,
  X,
} from "lucide-react";
import type { PortfolioItem } from "@/types/portfolio";
import { formatIndianNumber, usePortfolioData } from "@/lib/PortfolioContext";
import { PageShellMotion, RevealBlock, TiltCard } from "@/components/MotionPrimitives";
import { Canvas3DPolyhedron, FloatingOrb3D } from "@/components/Shapes3D";
import "@/styles/portfolio.css";

export function PortfolioPage() {
  const { data, loading } = usePortfolioData();
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedItem, setSelectedItem] = useState<PortfolioItem | null>(null);

  const categories = useMemo(() => {
    if (!data) return ["All"];
    const unique = Array.from(new Set(data.portfolioItems.map((item) => item.category)));
    return ["All", ...unique];
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    if (activeCategory === "All") return data.portfolioItems;
    return data.portfolioItems.filter((item) => item.category === activeCategory);
  }, [data, activeCategory]);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="h-96 animate-pulse rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const { profile, instagram, platforms } = data;

  return (
    <PageShellMotion>
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <section className="grid items-center gap-10 border-b border-[var(--border-glass)] pb-14 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
              INSTAGRAM PORTFOLIO & WORK
            </span>
            <h1 className="font-display mt-2 text-4xl font-bold sm:text-6xl">
              THE GAME IS <span className="text-[var(--accent-red-text)]">BETTER TOGETHER.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--text-body)]">
              Explore REX ER KHELA’s Instagram Reels, branded storytelling formats, and Bangaliana
              SMP community drops built for Bengali gaming audiences.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={profile.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-3d-red"
              >
                Visit @rexerkhela on Instagram <ExternalLink className="h-4 w-4" />
              </a>
              <Link to="/partnerships#inquiry" className="btn-3d-cream">
                Choose or Custom Plan <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="relative flex justify-center lg:col-span-5">
            <div className="pointer-events-none absolute -top-6 right-4 opacity-75">
              <Canvas3DPolyhedron size={160} />
            </div>
            <FloatingOrb3D size={40} variant="red" className="absolute bottom-2 left-6 z-20" />
            <div className="card-3d relative z-10 flex flex-col items-center p-6">
              <img
                src="/assets/rex-creator-optimized.jpg"
                alt={profile.brandName}
                width={900}
                height={900}
                className="animate-float-3d h-48 w-48 rounded-3xl border-2 border-[var(--accent-red-glow)] object-cover shadow-[0_18px_36px_-10px_rgba(220,38,38,0.55)] sm:h-56 sm:w-56"
              />
              <div className="font-mono-tech mt-4 text-center text-xs tracking-wider text-[var(--bg-cream)]">
                REX / ONLINE · {formatIndianNumber(instagram.followers)} FOLLOWERS
              </div>
              <div className="font-display mt-2 rounded-full bg-[var(--accent-red)] px-4 py-1 text-xs font-bold text-[#faf2e1]">
                Bengali Gaming + Community
              </div>
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Portfolio categories">
              {categories.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`portfolio-filter-pill ${active ? "is-active" : ""}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="portfolio-filter-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="portfolio-filter-bg"
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                  </button>
                );
              })}
            </div>
            <span className="font-mono-tech text-xs text-[var(--text-muted)]">
              Showing {filteredItems.length} item{filteredItems.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item, idx) => {
              const hasAnyMetrics =
                item.reach != null || item.saves != null || item.likes != null;

              return (
                <RevealBlock key={item.id} delay={idx * 0.05}>
                  <TiltCard className="portfolio-reel-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                        {item.category}
                      </span>
                      <span className="font-mono-tech rounded-full bg-[var(--bg-deep)] px-3 py-1 text-[11px] text-[var(--bg-cream)]">
                        {item.formatLabel}
                      </span>
                    </div>

                    <h2 className="font-display mt-4 text-xl font-bold text-[var(--text-main)]">
                      {item.title}
                    </h2>

                    {item.brandPartner && (
                      <span className="font-mono-tech mt-1 text-xs text-[var(--accent-amber)]">
                        {item.brandPartner}
                        {item.postedDate ? ` · ${item.postedDate}` : ""}
                      </span>
                    )}

                    <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--text-body)]">
                      {item.caption}
                    </p>

                    {hasAnyMetrics ? (
                      <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--border-glass)] pt-4 text-xs">
                        <div>
                          <span className="font-mono-tech flex items-center gap-1 text-[10px] text-[var(--text-muted)] uppercase">
                            <Radio className="h-3 w-3" /> Reach
                          </span>
                          <strong className="font-display text-sm font-bold text-[var(--bg-cream)]">
                            {formatIndianNumber(item.reach)}
                          </strong>
                        </div>
                        <div>
                          <span className="font-mono-tech flex items-center gap-1 text-[10px] text-[var(--text-muted)] uppercase">
                            <Bookmark className="h-3 w-3" /> Saves
                          </span>
                          <strong className="font-display text-sm font-bold text-[var(--accent-red-text)]">
                            {formatIndianNumber(item.saves)}
                          </strong>
                        </div>
                        <div>
                          <span className="font-mono-tech flex items-center gap-1 text-[10px] text-[var(--text-muted)] uppercase">
                            <Heart className="h-3 w-3" /> Likes
                          </span>
                          <strong className="font-display text-sm font-bold">
                            {formatIndianNumber(item.likes)}
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 rounded-2xl bg-[var(--bg-deep)]/70 p-3 text-xs text-[var(--text-muted)]">
                        {item.hookSummary || "Creative blueprint ready for brand activations."}
                      </div>
                    )}

                    <div className="mt-5 flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="font-display cursor-pointer text-xs font-bold text-[var(--accent-red-text)] uppercase hover:underline"
                      >
                        View Case Details ↗
                      </button>
                      {item.instagramUrl && (
                        <a
                          href={item.instagramUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono-tech inline-flex items-center gap-1 text-xs text-[var(--text-body)] hover:text-[var(--bg-cream)]"
                        >
                          Reel <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </TiltCard>
                </RevealBlock>
              );
            })}
          </div>
        </section>

        {/* Channels Grid */}
        <section className="mt-20">
          <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
            CREATOR ECOSYSTEM
          </span>
          <h2 className="font-display mt-2 text-3xl font-bold">Official Channels & Worlds</h2>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <a
              href={profile.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="channel-3d-tile group flex flex-col justify-between"
            >
              <div>
                <span className="font-mono-tech text-xs text-[var(--text-muted)]">01 / PRIMARY HUB</span>
                <h3 className="font-display mt-4 text-2xl font-bold group-hover:text-[var(--accent-red-text)]">
                  Instagram
                </h3>
                <p className="mt-2 text-sm text-[var(--text-body)]">
                  Short-form Reels, gaming stories & creator updates at {profile.handle}.
                </p>
              </div>
              <div className="mt-8 border-t border-[var(--border-glass)] pt-4">
                <strong className="font-display block text-xl font-bold text-[var(--bg-cream)]">
                  {formatIndianNumber(instagram.followers)} followers
                </strong>
                <span className="font-mono-tech mt-1 inline-flex items-center gap-1 text-xs text-[var(--accent-red-text)] uppercase">
                  Open Instagram <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </a>

            {platforms.map((plat, idx) => (
              <a
                key={plat.platform}
                href={plat.url}
                target="_blank"
                rel="noreferrer"
                className="channel-3d-tile group flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                    0{idx + 2} / {plat.platform.toUpperCase()}
                  </span>
                  <h3 className="font-display mt-4 text-2xl font-bold group-hover:text-[var(--accent-red-text)]">
                    {plat.displayName}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--text-body)]">
                    {plat.highlightLabel || plat.sourceLabel}
                  </p>
                </div>
                <div className="mt-8 border-t border-[var(--border-glass)] pt-4">
                  <strong className="font-display block text-xl font-bold text-[var(--text-main)]">
                    {plat.followers != null
                      ? `${formatIndianNumber(plat.followers)} ${plat.platform === "youtube" ? "subscribers" : "members"}`
                      : plat.handle}
                  </strong>
                  <span className="font-mono-tech mt-1 inline-flex items-center gap-1 text-xs text-[var(--bg-cream)] uppercase">
                    Visit {plat.displayName} <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* Rounded Case Detail Modal */}
        <AnimatePresence>
          {selectedItem && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
              onClick={() => setSelectedItem(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="portfolio-modal-title"
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.22 }}
                className="portfolio-modal-panel relative w-full max-w-xl p-7 sm:p-8"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Close detail"
                  onClick={() => setSelectedItem(null)}
                  className="absolute top-5 right-5 cursor-pointer rounded-full border border-[var(--border-glass)] bg-[var(--bg-deep)] p-2 text-[var(--text-body)] hover:border-[var(--border-red)] hover:text-[var(--bg-cream)]"
                >
                  <X className="h-4 w-4" />
                </button>

                <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                  {selectedItem.category} · {selectedItem.formatLabel}
                </span>
                <h3 id="portfolio-modal-title" className="font-display mt-2 pr-8 text-2xl font-bold">
                  {selectedItem.title}
                </h3>
                {selectedItem.brandPartner && (
                  <p className="font-mono-tech mt-1 text-xs text-[var(--accent-amber)]">
                    Partner / Series: {selectedItem.brandPartner}
                  </p>
                )}

                <p className="mt-4 text-sm leading-relaxed text-[var(--text-body)]">
                  {selectedItem.caption}
                </p>

                {selectedItem.hookSummary && (
                  <div className="mt-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-deep)] p-4 text-xs text-[var(--text-body)]">
                    <strong className="font-mono-tech block text-[var(--bg-cream)] uppercase">
                      Creative Structure / Hook
                    </strong>
                    <span className="mt-1 block">{selectedItem.hookSummary}</span>
                  </div>
                )}

                <div className="mt-5 grid grid-cols-3 gap-2 border-y border-[var(--border-glass)] py-4 text-center">
                  <div>
                    <span className="font-mono-tech block text-[10px] text-[var(--text-muted)] uppercase">
                      Reach
                    </span>
                    <strong className="font-display text-sm font-bold text-[var(--bg-cream)]">
                      {formatIndianNumber(selectedItem.reach)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-mono-tech block text-[10px] text-[var(--text-muted)] uppercase">
                      Saves
                    </span>
                    <strong className="font-display text-sm font-bold text-[var(--accent-red-text)]">
                      {formatIndianNumber(selectedItem.saves)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-mono-tech flex items-center justify-center gap-0.5 text-[10px] text-[var(--text-muted)] uppercase">
                      <Heart className="h-2.5 w-2.5" /> Likes
                    </span>
                    <strong className="font-display text-sm font-bold">
                      {formatIndianNumber(selectedItem.likes)}
                    </strong>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    to="/partnerships?plan=reel#inquiry"
                    onClick={() => setSelectedItem(null)}
                    className="btn-3d-red"
                  >
                    Book Similar Format <ArrowUpRight className="h-4 w-4" />
                  </Link>
                  {selectedItem.instagramUrl && (
                    <a
                      href={selectedItem.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-3d-glass"
                    >
                      Open Instagram <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </PageShellMotion>
  );
}
