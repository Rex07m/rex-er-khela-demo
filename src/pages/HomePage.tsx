import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowUpRight,
  Bookmark,
  Flame,
  Gamepad2,
  Layers,
  Radio,
  Sparkles,
  Users,
} from "lucide-react";
import { formatDateShort, usePortfolioData } from "@/lib/PortfolioContext";
import {
  AnimatedCounter,
  OrbWaveDivider,
  PageShellMotion,
  RevealBlock,
  TiltCard,
} from "@/components/MotionPrimitives";
import {
  Canvas3DPolyhedron,
  FloatingCube3D,
  FloatingOrb3D,
} from "@/components/Shapes3D";
import { Rex3DShooter } from "@/components/Rex3DShooter";
import "@/styles/home.css";

export function HomePage() {
  const { data, loading } = usePortfolioData();
  const reduced = useReducedMotion();

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="h-96 animate-pulse rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const { profile, instagram, platforms, portfolioItems } = data;
  const yt = platforms.find((p) => p.platform === "youtube");
  const featuredItems = portfolioItems.slice(0, 3);

  return (
    <PageShellMotion>
      {/* BENGALI CREAM-RED-BLACK 3D HERO */}
      <section className="home-hero-bg border-b border-[var(--border-glass)]">
        <div className="bg-alpona-mesh pointer-events-none absolute inset-0 opacity-65" aria-hidden="true" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:py-20">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="font-mono-tech inline-flex items-center gap-2.5 rounded-full border border-[var(--border-red)] bg-[var(--bg-surface)]/90 px-4 py-1.5 text-xs tracking-wider text-[var(--bg-cream)] uppercase"
            >
              <span className="animate-pulse-soft inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent-red-glow)] shadow-[0_0_12px_var(--accent-red-glow)]" />
              <span className="font-bengali text-[var(--accent-red-text)]">রেক্স এর খেলা</span> ·{" "}
              {profile.handle}
            </motion.div>

            <motion.h1
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="font-display mt-6 text-5xl leading-[1.03] font-bold tracking-tight text-[var(--bg-cream)] sm:text-6xl lg:text-7xl"
            >
              {profile.heroHeadlineTop}
              <br />
              <span className="bg-gradient-to-r from-[#ff3b47] via-[#faf2e1] to-[#f59e0b] bg-clip-text text-transparent">
                {profile.heroHeadlineAccent}
              </span>
            </motion.h1>

            <motion.p
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16 }}
              className="mt-6 max-w-xl text-base leading-relaxed text-[var(--text-body)] sm:text-lg"
            >
              {profile.heroIntro}
            </motion.p>

            <motion.div
              initial={reduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.24 }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <Link to="/partnerships#inquiry" className="btn-3d-red">
                Choose or Custom Plan <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link to="/media-kit" className="btn-3d-cream">
                Instagram Media Kit <ArrowDown className="h-4 w-4" />
              </Link>
              <a href="#play-arena" className="btn-3d-glass">
                <Gamepad2 className="h-4 w-4 text-[var(--accent-red-text)]" /> Play 3D Shooter
              </a>
            </motion.div>

            {/* Quick Proof Strip (NO Views / NO Shares!) */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.32 }}
              className="mt-10 grid max-w-lg grid-cols-3 gap-3 rounded-3xl border border-[var(--border-glass)] bg-[var(--bg-surface)]/80 p-4 backdrop-blur-md sm:gap-5 sm:p-5"
            >
              <div className="min-w-0">
                <span className="font-display block text-lg font-bold text-[var(--bg-cream)] sm:text-2xl">
                  <AnimatedCounter value={instagram.followers} suffix="+" />
                </span>
                <span className="font-mono-tech mt-0.5 block text-[10px] text-[var(--text-muted)] uppercase sm:text-[11px]">
                  IG Followers
                </span>
              </div>
              <div className="min-w-0">
                <span className="font-display block text-lg font-bold text-[var(--accent-red-text)] sm:text-2xl">
                  <AnimatedCounter value={instagram.postsCount} />
                </span>
                <span className="font-mono-tech mt-0.5 block text-[10px] text-[var(--text-muted)] uppercase sm:text-[11px]">
                  Posts / Reels
                </span>
              </div>
              <div className="min-w-0">
                <span className="font-display block text-lg font-bold text-[var(--accent-amber)] sm:text-2xl">
                  <AnimatedCounter value={yt?.followers ?? 0} suffix="+" />
                </span>
                <span className="font-mono-tech mt-0.5 block text-[10px] text-[var(--text-muted)] uppercase sm:text-[11px]">
                  YT Subscribers
                </span>
              </div>
            </motion.div>
          </div>

          {/* Right 3D Geometry + Portrait Stage */}
          <motion.div
            initial={reduced ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.14 }}
            className="hero-stage-3d lg:col-span-5"
          >
            <div className="pointer-events-none absolute -top-4 -right-4 opacity-85">
              <Canvas3DPolyhedron size={210} />
            </div>

            <div
              aria-hidden="true"
              className="ring-3d-orbit h-[320px] w-[320px] sm:h-[390px] sm:w-[390px]"
            />
            <div
              aria-hidden="true"
              className="ring-3d-orbit ring-3d-orbit-red h-[260px] w-[260px] sm:h-[320px] sm:w-[320px]"
            />

            <div className="absolute bottom-6 left-2 z-20 hidden sm:block">
              <FloatingCube3D />
            </div>
            <FloatingOrb3D size={44} variant="red" className="absolute top-12 left-4 z-20" />
            <FloatingOrb3D size={30} variant="cream" className="absolute right-8 bottom-14 z-20" />

            <div className="hero-hud-chip top-4 left-6 text-[var(--bg-cream)]">
              REX / PLAYER 01
            </div>
            <div className="hero-hud-chip top-8 right-4 !border-[var(--border-red)] text-[var(--accent-red-text)]">
              {profile.levelBadge} ✦
            </div>

            <div className="animate-float-3d relative z-10 flex flex-col items-center">
              <div className="portrait-capsule-3d w-fit">
                <img
                  src="/assets/rex-creator-optimized.jpg"
                  alt={`${profile.brandName} — ${profile.creatorName}`}
                  width={900}
                  height={900}
                  className="h-56 w-56 object-cover sm:h-72 sm:w-72"
                />
              </div>
              <div className="font-mono-tech mt-4 max-w-[300px] rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)]/90 px-4 py-1 text-center text-[11px] tracking-wider text-[var(--text-body)] uppercase">
                {profile.creatorName} · {profile.audienceRegion}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <OrbWaveDivider label="বাংলা গেমিং · INSTAGRAM SNAPSHOT" />

      {/* BENGALI CREAM SCOREBOARD (NO Total Views / NO Total Shares!) */}
      <section className="mx-auto max-w-7xl px-5 pt-12 sm:px-8">
        <RevealBlock>
          <div className="home-scoreboard-cream p-6 sm:p-9">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#120b0e]/15 pb-5">
              <div>
                <span className="font-mono-tech text-xs font-semibold tracking-widest text-[#b91c1c] uppercase">
                  CREATOR ACCOUNT SNAPSHOT
                </span>
                <h2 className="font-display mt-1 text-2xl font-bold text-[#120b0e] sm:text-3xl">
                  Community & Audience Proof.
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono-tech rounded-full bg-[#120b0e] px-3.5 py-1 text-xs text-[#faf2e1]">
                  {instagram.periodStart && instagram.periodEnd
                    ? `${instagram.periodStart} → ${instagram.periodEnd}`
                    : `Updated ${formatDateShort(instagram.updatedAt)}`}
                </span>
                <Link
                  to="/media-kit"
                  className="font-display inline-flex items-center gap-1.5 rounded-full bg-[#dc2626] px-4 py-1.5 text-xs font-bold text-[#faf2e1] transition hover:bg-[#b91c1c]"
                >
                  Full Media Kit <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="scoreboard-cream-tile">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d] uppercase">
                  <Users className="h-3.5 w-3.5" /> Followers
                </div>
                <div className="font-display mt-2 text-2xl font-bold text-[#120b0e] sm:text-3xl">
                  <AnimatedCounter value={instagram.followers} />
                </div>
              </div>

              <div className="scoreboard-cream-tile">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d] uppercase">
                  <Radio className="h-3.5 w-3.5" /> Total Reach
                </div>
                <div className="font-display mt-2 text-2xl font-bold text-[#120b0e] sm:text-3xl">
                  <AnimatedCounter
                    value={instagram.totalReach}
                    fallbackText="Pending Entry"
                    className={instagram.totalReach == null ? "!text-base !text-[#7f1d1d]" : ""}
                  />
                </div>
              </div>

              <div className="scoreboard-cream-tile">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d] uppercase">
                  <Bookmark className="h-3.5 w-3.5" /> Total Saves
                </div>
                <div className="font-display mt-2 text-2xl font-bold text-[#120b0e] sm:text-3xl">
                  <AnimatedCounter
                    value={instagram.totalSaves}
                    fallbackText="Pending Entry"
                    className={instagram.totalSaves == null ? "!text-base !text-[#7f1d1d]" : ""}
                  />
                </div>
              </div>

              <div className="scoreboard-cream-tile">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d] uppercase">
                  <Layers className="h-3.5 w-3.5" /> Posts / Reels
                </div>
                <div className="font-display mt-2 text-2xl font-bold text-[#120b0e] sm:text-3xl">
                  <AnimatedCounter value={instagram.postsCount} />
                </div>
              </div>
            </div>
          </div>
        </RevealBlock>
      </section>

      {/* BRAND IDENTITY & PILLARS */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <RevealBlock>
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6">
              <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
                THE PLAYER BEHIND THE PIXELS
              </span>
              <h2 className="font-display mt-2 text-3xl font-bold sm:text-4xl lg:text-5xl">
                Games are the setting.
                <br />
                <span className="text-[var(--accent-red-text)]">Community is the story.</span>
              </h2>
            </div>
            <div className="lg:col-span-6">
              <p className="text-base leading-relaxed text-[var(--text-body)]">
                {profile.creatorStory}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {profile.subNiches.map((niche) => (
                  <span
                    key={niche}
                    className="font-mono-tech rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)] px-3.5 py-1 text-xs text-[var(--bg-cream)]"
                  >
                    {niche}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </RevealBlock>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {profile.contentPillars.map((pillar, idx) => (
            <RevealBlock key={pillar.title} delay={idx * 0.06}>
              <TiltCard className="card-3d h-full p-7">
                <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                  0{idx + 1} / CONTENT PILLAR
                </span>
                <h3 className="font-display mt-4 text-xl font-bold text-[var(--bg-cream)]">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-body)]">
                  {pillar.description}
                </p>
              </TiltCard>
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* PLAYABLE 3D FACE SHOOTER ON HOME */}
      <section id="play-arena" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-6 sm:px-8">
        <RevealBlock>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
                UNLIMITED 3D BLENDER SHOOTER · WEEKLY 50% TOURNAMENT
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
                Play REX 3D Runner &amp; Blaster
              </h2>
            </div>
            <Link to="/arcade" className="btn-3d-glass">
              Full Arena &amp; Weekly 50% Prize <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <Rex3DShooter compact />
        </RevealBlock>
      </section>

      {/* FEATURED PORTFOLIO */}
      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <RevealBlock>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-amber)] uppercase">
                INSTAGRAM REELS & FORMATS
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
                Built for community recall & saves.
              </h2>
            </div>
            <Link to="/portfolio" className="btn-3d-glass">
              Explore Full Portfolio <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </RevealBlock>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {featuredItems.map((item, idx) => (
            <RevealBlock key={item.id} delay={idx * 0.06}>
              <TiltCard className="card-3d flex h-full flex-col p-6">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-glass)] pb-3">
                  <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                    {item.category}
                  </span>
                  <span className="font-mono-tech rounded-full bg-[var(--bg-deep)] px-3 py-0.5 text-[11px] text-[var(--bg-cream)]">
                    {item.formatLabel}
                  </span>
                </div>
                <h3 className="font-display mt-4 text-xl font-bold">{item.title}</h3>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[var(--text-body)]">
                  {item.caption}
                </p>
                {item.hookSummary && (
                  <div className="mt-4 rounded-2xl bg-[var(--bg-deep)]/75 p-3 text-xs text-[var(--text-muted)]">
                    {item.hookSummary}
                  </div>
                )}
                <div className="mt-5 flex items-center justify-between border-t border-[var(--border-glass)] pt-4 text-xs">
                  <span className="font-mono-tech text-[var(--text-muted)]">
                    {item.reach != null
                      ? `${item.reach.toLocaleString("en-IN")} reach`
                      : item.brandPartner || "Format Showcase"}
                  </span>
                  <Link
                    to="/portfolio"
                    className="font-display inline-flex items-center gap-1 font-semibold text-[var(--bg-cream)] hover:underline"
                  >
                    Inspect <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </TiltCard>
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* FINAL COLLABORATION CTA */}
      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <RevealBlock>
          <div className="card-3d relative overflow-hidden p-8 text-center sm:p-14">
            <FloatingOrb3D
              size={64}
              variant="red"
              className="pointer-events-none absolute -top-4 -left-4 opacity-50"
            />
            <FloatingOrb3D
              size={52}
              variant="cream"
              className="pointer-events-none absolute -right-3 -bottom-3 opacity-50"
            />

            <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
              READY TO COLLABORATE?
            </span>
            <h2 className="font-display mt-3 text-3xl font-bold sm:text-5xl">
              Choose a plan or request a{" "}
              <span className="text-[var(--accent-red-text)]">custom campaign.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-[var(--text-body)]">
              Pick from ready-made partnership packages starting at ₹1,499 or submit a tailored
              custom plan request built for your launch.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link to="/partnerships#inquiry" className="btn-3d-red">
                <Flame className="h-4 w-4" /> Choose or Custom Plan <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link to="/arcade" className="btn-3d-cream">
                <Sparkles className="h-4 w-4" /> Play 3D Shooter
              </Link>
            </div>
          </div>
        </RevealBlock>
      </section>
    </PageShellMotion>
  );
}
