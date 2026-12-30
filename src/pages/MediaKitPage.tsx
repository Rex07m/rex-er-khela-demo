import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Bookmark,
  Calendar,
  Download,
  Heart,
  Layers,
  MessageCircle,
  Radio,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  formatDateShort,
  formatIndianNumber,
  usePortfolioData,
} from "@/lib/PortfolioContext";
import {
  AnimatedCounter,
  PageShellMotion,
  RevealBlock,
  TiltCard,
} from "@/components/MotionPrimitives";
import { AnimatedRatioBars, GrowthTimelineChart } from "@/components/DashboardCharts";
import "@/styles/media-kit.css";

export function MediaKitPage() {
  const { data, loading } = usePortfolioData();

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="h-96 animate-pulse rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const { profile, instagram, history, platforms } = data;
  const yt = platforms.find((p) => p.platform === "youtube");
  const dc = platforms.find((p) => p.platform === "discord");

  const saveToReachRate =
    instagram.totalReach && instagram.totalReach > 0 && instagram.totalSaves != null
      ? ((instagram.totalSaves / instagram.totalReach) * 100).toFixed(2)
      : null;

  return (
    <PageShellMotion>
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="flex flex-col justify-between gap-6 border-b border-[var(--border-glass)] pb-8 lg:flex-row lg:items-end">
          <div>
            <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
              INSTAGRAM MEDIA KIT & AUDIENCE INSIGHTS
            </span>
            <h1 className="font-display mt-2 text-4xl font-bold sm:text-6xl">
              REX ER <span className="text-[var(--accent-red-text)]">KHELA</span>
            </h1>
            <p className="mt-3 text-base text-[var(--text-body)]">
              {profile.creatorName} · {profile.primaryNiche} · {profile.audienceRegion}
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-3">
            <button type="button" onClick={() => window.print()} className="btn-3d-glass">
              <Download className="h-4 w-4" /> Save as PDF
            </button>
            <Link to="/partnerships#inquiry" className="btn-3d-red">
              Choose / Custom Plan <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="kit-stamp-pill mt-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-tech inline-flex items-center gap-2 text-[var(--bg-cream)] uppercase">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-red-text)]" />
              Reporting Window:{" "}
              {instagram.periodStart && instagram.periodEnd
                ? `${instagram.periodStart} to ${instagram.periodEnd}`
                : "Latest snapshot"}
            </span>
            <span className="text-[var(--text-muted)]">|</span>
            <span className="text-[var(--text-body)]">{instagram.sourceLabel}</span>
          </div>
          <span className="font-mono-tech text-[var(--text-muted)]">
            Last Updated: {formatDateShort(instagram.updatedAt)}
          </span>
        </div>

        {/* METRICS GRID (NO Total Views, NO Total Shares!) */}
        <section className="mt-8" aria-label="Instagram Creator Metrics">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <RevealBlock>
              <TiltCard className="kit-metric-card h-full">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs text-[var(--bg-cream)] uppercase">
                    Followers
                  </span>
                  <Users className="h-4 w-4 text-[var(--accent-red-text)]" />
                </div>
                <div className="font-display mt-4 text-4xl font-bold text-[var(--bg-cream)]">
                  <AnimatedCounter value={instagram.followers} />
                </div>
                <p className="mt-3 text-xs text-[var(--text-body)]">
                  Creator account:{" "}
                  <a
                    href={profile.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--accent-red-text)] underline"
                  >
                    {profile.handle} ↗
                  </a>
                </p>
              </TiltCard>
            </RevealBlock>

            <RevealBlock delay={0.05}>
              <TiltCard className="kit-metric-card accent-cream h-full">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs text-[var(--accent-amber)] uppercase">
                    Total Reach
                  </span>
                  <Radio className="h-4 w-4 text-[var(--accent-amber)]" />
                </div>
                <div className="font-display mt-4 text-3xl font-bold text-[var(--text-main)] sm:text-4xl">
                  <AnimatedCounter
                    value={instagram.totalReach}
                    fallbackText="Pending Update"
                    className={instagram.totalReach == null ? "kit-pending-pill" : ""}
                  />
                </div>
                <p className="mt-3 text-xs text-[var(--text-body)]">
                  {instagram.nonFollowerPct != null
                    ? `${instagram.nonFollowerPct}% reached from non-followers`
                    : "Unique accounts reached"}
                </p>
              </TiltCard>
            </RevealBlock>

            <RevealBlock delay={0.1}>
              <TiltCard className="kit-metric-card h-full">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                    Total Saves
                  </span>
                  <Bookmark className="h-4 w-4 text-[var(--accent-red-text)]" />
                </div>
                <div className="font-display mt-4 text-3xl font-bold text-[var(--text-main)] sm:text-4xl">
                  <AnimatedCounter
                    value={instagram.totalSaves}
                    fallbackText="Pending Update"
                    className={instagram.totalSaves == null ? "kit-pending-pill" : ""}
                  />
                </div>
                <p className="mt-3 text-xs text-[var(--text-body)]">
                  {saveToReachRate
                    ? `${saveToReachRate}% save-to-reach bookmark ratio`
                    : "High-intent bookmarks & saves"}
                </p>
              </TiltCard>
            </RevealBlock>

            <RevealBlock delay={0.12}>
              <TiltCard className="kit-metric-card accent-cream h-full">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs text-[var(--bg-cream)] uppercase">
                    Posts & Reels Covered
                  </span>
                  <Layers className="h-4 w-4 text-[var(--bg-cream)]" />
                </div>
                <div className="font-display mt-4 text-4xl font-bold text-[var(--bg-cream)]">
                  <AnimatedCounter value={instagram.postsCount} />
                </div>
                <p className="mt-3 text-xs text-[var(--text-body)]">
                  Active creator drops in reporting period
                </p>
              </TiltCard>
            </RevealBlock>

            <RevealBlock delay={0.14}>
              <TiltCard className="kit-metric-card h-full sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                    Engagement Pulse
                  </span>
                  <TrendingUp className="h-4 w-4 text-[var(--accent-red-text)]" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-4">
                  <div>
                    <span className="font-mono-tech flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <Heart className="h-3.5 w-3.5 text-[var(--accent-red-text)]" /> Likes
                    </span>
                    <strong className="font-display mt-1 block text-2xl font-bold">
                      {formatIndianNumber(instagram.totalLikes)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-mono-tech flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <MessageCircle className="h-3.5 w-3.5 text-[var(--bg-cream)]" /> Comments
                    </span>
                    <strong className="font-display mt-1 block text-2xl font-bold">
                      {formatIndianNumber(instagram.totalComments)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-mono-tech block text-xs text-[var(--text-muted)]">
                      Profile Visits
                    </span>
                    <strong className="font-display mt-1 block text-2xl font-bold">
                      {formatIndianNumber(instagram.profileVisits)}
                    </strong>
                  </div>
                </div>
              </TiltCard>
            </RevealBlock>
          </div>

          {instagram.notes && (
            <div className="mt-5 rounded-2xl border border-[var(--border-red)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs text-[var(--text-body)]">
              <strong className="text-[var(--bg-cream)]">Creator Note:</strong> {instagram.notes}
            </div>
          )}
        </section>

        <section className="mt-10 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <GrowthTimelineChart history={history} />
          </div>
          <div className="card-3d p-6 lg:col-span-5">
            <span className="font-mono-tech text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
              NICHE & FORMAT BREAKDOWN
            </span>
            <h3 className="font-display mt-1 text-xl font-bold">Content Mix & Niche Focus</h3>
            <p className="mt-2 text-sm text-[var(--text-body)]">{profile.primaryNiche}</p>
            <div className="mt-5">
              <AnimatedRatioBars
                items={profile.formatMix}
                accentColor="linear-gradient(90deg, #dc2626, #faf2e1)"
              />
            </div>
            <div className="mt-6 border-t border-[var(--border-glass)] pt-4">
              <span className="font-mono-tech block text-xs text-[var(--text-muted)] uppercase">
                Active Sub-Niches & Language
              </span>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <span className="font-mono-tech rounded-full bg-[var(--accent-red)] px-3 py-1 text-xs font-semibold text-[#faf2e1]">
                  {profile.primaryLanguage}
                </span>
                {profile.subNiches.map((niche) => (
                  <span
                    key={niche}
                    className="font-mono-tech rounded-full border border-[var(--border-glass)] bg-[var(--bg-deep)] px-3 py-1 text-xs text-[var(--text-body)]"
                  >
                    {niche}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card-3d mt-10 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-glass)] pb-4">
            <div>
              <span className="font-mono-tech text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
                AUDIENCE DEMOGRAPHICS
              </span>
              <h2 className="font-display mt-1 text-2xl font-bold">Who Watches @rexerkhela</h2>
            </div>
            <div className="font-mono-tech rounded-full border border-[var(--border-glass)] bg-[var(--bg-deep)] px-4 py-1.5 text-xs text-[var(--text-body)]">
              Peak Active Hours: {profile.demographics.peakHours || "Not set"}
            </div>
          </div>

          {!profile.demographics.configured && (
            <p className="mt-4 rounded-2xl border border-dashed border-[var(--border-red)] bg-[var(--accent-red-soft)] px-4 py-3 text-xs text-[var(--bg-cream)]">
              {profile.demographics.note ||
                "Demographic percentages can be updated anytime from the separate Admin Website."}
            </p>
          )}

          <div className="mt-6 grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="font-mono-tech mb-4 text-xs tracking-wider text-[var(--bg-cream)] uppercase">
                Top Regions / Countries
              </h3>
              <AnimatedRatioBars
                items={profile.demographics.topRegions}
                accentColor="linear-gradient(90deg, #faf2e1, #dc2626)"
              />
            </div>
            <div>
              <h3 className="font-mono-tech mb-4 text-xs tracking-wider text-[var(--accent-amber)] uppercase">
                Age Distribution
              </h3>
              <AnimatedRatioBars
                items={profile.demographics.ageBrackets}
                accentColor="linear-gradient(90deg, #f59e0b, #faf2e1)"
              />
            </div>
            <div>
              <h3 className="font-mono-tech mb-4 text-xs tracking-wider text-[var(--accent-red-text)] uppercase">
                Gender Split
              </h3>
              <AnimatedRatioBars
                items={[
                  { label: "Men", pct: profile.demographics.genderSplit.menPct },
                  { label: "Women", pct: profile.demographics.genderSplit.womenPct },
                ]}
                accentColor="linear-gradient(90deg, #dc2626, #ff7a7a)"
              />
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          {yt && (
            <div className="card-3d p-6">
              <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
                <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                  YOUTUBE / LONG-FORM + LIVE
                </span>
                <a
                  href={yt.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-tech text-xs text-[var(--bg-cream)] hover:underline"
                >
                  {yt.handle} ↗
                </a>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4">
                <div>
                  <span className="font-display block text-2xl font-bold text-[var(--bg-cream)]">
                    <AnimatedCounter value={yt.followers} />
                  </span>
                  <span className="font-mono-tech text-[11px] text-[var(--text-muted)] uppercase">
                    Subscribers
                  </span>
                </div>
                <div>
                  <span className="font-display block text-2xl font-bold text-[var(--accent-red-text)]">
                    <AnimatedCounter value={yt.contentCount} />
                  </span>
                  <span className="font-mono-tech text-[11px] text-[var(--text-muted)] uppercase">
                    Public Videos
                  </span>
                </div>
              </div>
              <p className="mt-4 text-xs text-[var(--text-muted)]">{yt.sourceLabel}</p>
            </div>
          )}

          {dc && (
            <div className="card-3d p-6">
              <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
                <span className="font-mono-tech text-xs text-[var(--accent-amber)] uppercase">
                  DISCORD / COMMUNITY WORLD
                </span>
                <a
                  href={dc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono-tech text-xs text-[var(--bg-cream)] hover:underline"
                >
                  Join Server ↗
                </a>
              </div>
              <h3 className="font-display mt-5 text-2xl font-bold">{dc.highlightLabel}</h3>
              <p className="mt-2 text-sm text-[var(--text-body)]">
                Community hub powering Bangaliana SMP lore, creator collaborations, and player events.
              </p>
              <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  {dc.followers != null
                    ? `${formatIndianNumber(dc.followers)} community members`
                    : dc.handle}
                </span>
                <span>{dc.sourceLabel}</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </PageShellMotion>
  );
}
