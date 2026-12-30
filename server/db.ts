import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDir = path.resolve(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.REX_DB_PATH
  ? path.resolve(process.env.REX_DB_PATH)
  : path.join(dataDir, "rex-portfolio.db");
export const db = new DatabaseSync(dbPath);

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      creator_name TEXT NOT NULL,
      brand_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      tagline TEXT NOT NULL,
      hero_headline_top TEXT NOT NULL,
      hero_headline_accent TEXT NOT NULL,
      hero_intro TEXT NOT NULL,
      creator_story TEXT NOT NULL,
      level_badge TEXT NOT NULL,
      primary_niche TEXT NOT NULL,
      sub_niches_json TEXT NOT NULL,
      primary_language TEXT NOT NULL,
      audience_region TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      instagram_url TEXT NOT NULL,
      youtube_url TEXT NOT NULL,
      discord_url TEXT NOT NULL,
      community_name TEXT NOT NULL,
      content_pillars_json TEXT NOT NULL,
      format_mix_json TEXT NOT NULL,
      demographics_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS instagram_dashboard (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      followers INTEGER NOT NULL DEFAULT 0,
      total_views INTEGER NOT NULL DEFAULT 0,
      total_reach INTEGER,
      total_shares INTEGER,
      total_saves INTEGER,
      total_likes INTEGER,
      total_comments INTEGER,
      median_views INTEGER,
      posts_count INTEGER NOT NULL DEFAULT 0,
      non_follower_pct REAL,
      profile_visits INTEGER,
      period_start TEXT NOT NULL DEFAULT '',
      period_end TEXT NOT NULL DEFAULT '',
      source_label TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS metric_history (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      followers INTEGER NOT NULL DEFAULT 0,
      total_views INTEGER NOT NULL DEFAULT 0,
      total_reach INTEGER,
      total_shares INTEGER,
      total_saves INTEGER,
      recorded_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS other_platforms (
      platform TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      handle TEXT NOT NULL,
      url TEXT NOT NULL,
      followers INTEGER,
      views INTEGER,
      content_count INTEGER,
      highlight_label TEXT NOT NULL DEFAULT '',
      source_label TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS portfolio_items (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      format_label TEXT NOT NULL,
      instagram_url TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL,
      hook_summary TEXT NOT NULL DEFAULT '',
      brand_partner TEXT NOT NULL DEFAULT '',
      views INTEGER,
      reach INTEGER,
      shares INTEGER,
      saves INTEGER,
      likes INTEGER,
      posted_date TEXT NOT NULL DEFAULT '',
      accent TEXT NOT NULL DEFAULT 'yellow',
      featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partnership_plans (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      deliverables_json TEXT NOT NULL,
      price_inr INTEGER NOT NULL,
      featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      brand TEXT NOT NULL,
      plan_type TEXT NOT NULL DEFAULT 'preset',
      plan_id TEXT NOT NULL,
      plan_title TEXT NOT NULL,
      custom_deliverables_json TEXT NOT NULL DEFAULT '[]',
      budget_inr INTEGER NOT NULL,
      timeline TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      customer_id TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      owner_notes TEXT NOT NULL DEFAULT '',
      email_sent INTEGER NOT NULL DEFAULT 0,
      email_status TEXT NOT NULL DEFAULT 'not_configured',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS inquiries_created_idx ON inquiries(created_at DESC);

    CREATE TABLE IF NOT EXISTS customer_accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
      bio TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_sessions (
      token_hash TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS customer_sessions_expiry_idx ON customer_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_password_resets (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL COLLATE NOCASE,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_login_attempts (
      ip_hash TEXT NOT NULL,
      attempted_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS admin_login_attempts_window_idx
      ON admin_login_attempts(ip_hash, attempted_at);

    CREATE TABLE IF NOT EXISTS game_scores (
      id TEXT PRIMARY KEY,
      player_tag TEXT NOT NULL,
      mode TEXT NOT NULL,
      score INTEGER NOT NULL,
      combo_max INTEGER NOT NULL DEFAULT 1,
      level_reached INTEGER NOT NULL DEFAULT 1,
      week_key TEXT NOT NULL DEFAULT '',
      claim_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS game_scores_mode_idx
      ON game_scores(mode, score DESC, created_at ASC);

    CREATE TABLE IF NOT EXISTS weekly_vouchers (
      week_key TEXT PRIMARY KEY,
      winner_tag TEXT NOT NULL,
      winning_score INTEGER NOT NULL,
      level_reached INTEGER NOT NULL DEFAULT 1,
      coupon_code TEXT NOT NULL UNIQUE,
      discount_pct INTEGER NOT NULL DEFAULT 50,
      claim_hash TEXT NOT NULL DEFAULT '',
      redeemed INTEGER NOT NULL DEFAULT 0,
      redeemed_inquiry_id TEXT,
      awarded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Additive migration guard for existing databases
  const inqCols = db.prepare("PRAGMA table_info(inquiries)").all() as Array<{ name: string }>;
  const colNames = new Set(inqCols.map((c) => c.name));
  if (!colNames.has("plan_type")) {
    db.exec("ALTER TABLE inquiries ADD COLUMN plan_type TEXT NOT NULL DEFAULT 'preset'");
  }
  if (!colNames.has("custom_deliverables_json")) {
    db.exec("ALTER TABLE inquiries ADD COLUMN custom_deliverables_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!colNames.has("coupon_code")) {
    db.exec("ALTER TABLE inquiries ADD COLUMN coupon_code TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has("discount_pct")) {
    db.exec("ALTER TABLE inquiries ADD COLUMN discount_pct INTEGER NOT NULL DEFAULT 0");
  }

  const gameCols = db.prepare("PRAGMA table_info(game_scores)").all() as Array<{ name: string }>;
  const gameColNames = new Set(gameCols.map((c) => c.name));
  if (!gameColNames.has("level_reached")) {
    db.exec("ALTER TABLE game_scores ADD COLUMN level_reached INTEGER NOT NULL DEFAULT 1");
  }
  if (!gameColNames.has("week_key")) {
    db.exec("ALTER TABLE game_scores ADD COLUMN week_key TEXT NOT NULL DEFAULT ''");
  }
  if (!gameColNames.has("claim_hash")) {
    db.exec("ALTER TABLE game_scores ADD COLUMN claim_hash TEXT NOT NULL DEFAULT ''");
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS game_scores_week_idx
      ON game_scores(week_key, score DESC, level_reached DESC, created_at ASC);
  `);

  seedInitialData();
}

function seedInitialData() {
  const now = Math.floor(Date.now() / 1000);

  const profileCount = db.prepare("SELECT COUNT(*) AS count FROM site_profile").get() as {
    count: number;
  };

  if (profileCount.count === 0) {
    const subNiches = [
      "Bengali Gaming Storytelling",
      "Minecraft & Bangaliana SMP",
      "Short-Form High-Retention Reels",
      "Creator Livestreams & Co-op",
    ];

    const contentPillars = [
      {
        title: "Story-Driven Reels",
        description:
          "Fast-paced Bengali gaming edits, clutch moments, and narrative hooks engineered for high shares.",
        accent: "pink",
      },
      {
        title: "Bangaliana SMP World",
        description:
          "Collaborative multiplayer lore, creator crossovers, and community-led server activations.",
        accent: "teal",
      },
      {
        title: "Authentic Brand Play",
        description:
          "Native product & game integrations tailored for Bengali-speaking Gen-Z players without forced ad reads.",
        accent: "yellow",
      },
    ];

    const formatMix = [
      { label: "Instagram Reels", pct: 70 },
      { label: "Instagram Stories", pct: 20 },
      { label: "Carousels & Highlights", pct: 10 },
    ];

    const demographics = {
      configured: false,
      note: "Update audience percentages directly from your Instagram Professional Dashboard inside the separate Admin Website.",
      topRegions: [
        { label: "Bangladesh", pct: 0 },
        { label: "India (West Bengal & Assam)", pct: 0 },
        { label: "Other Bengali Diaspora", pct: 0 },
      ],
      ageBrackets: [
        { label: "13-17", pct: 0 },
        { label: "18-24", pct: 0 },
        { label: "25-34", pct: 0 },
        { label: "35+", pct: 0 },
      ],
      genderSplit: { menPct: 0, womenPct: 0 },
      peakHours: "8:00 PM - 11:30 PM BST/IST",
    };

    db.prepare(
      `INSERT INTO site_profile (
        id, creator_name, brand_name, handle, tagline,
        hero_headline_top, hero_headline_accent, hero_intro, creator_story,
        level_badge, primary_niche, sub_niches_json, primary_language, audience_region,
        contact_email, instagram_url, youtube_url, discord_url, community_name,
        content_pillars_json, format_mix_json, demographics_json, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "Pritam Das",
      "REX ER KHELA",
      "@rexerkhela",
      "Good games. Great stories.",
      "GOOD GAMES.",
      "GREAT STORIES.",
      "I'm Pritam Das — REX ER KHELA. I craft high-retention Bengali gaming Reels, live adventures, and community worlds that audiences actually share.",
      "REX ER KHELA blends expressive gameplay, Bengali humor, and creator-led SMP worlds. Every drop is built around community energy — giving gaming and tech brands an authentic seat inside the conversation.",
      "LVL 26",
      "Bengali Gaming & Story-Driven Reels",
      JSON.stringify(subNiches),
      "Bengali + English",
      "Bangladesh & Bengali-speaking India",
      "jogajog.rexerkhela@gmail.com",
      "https://www.instagram.com/rexerkhela/",
      "https://www.youtube.com/@rexerkhela",
      "https://discord.gg/banglagamers",
      "Bangaliana SMP · Bangla Gamers",
      JSON.stringify(contentPillars),
      JSON.stringify(formatMix),
      JSON.stringify(demographics),
      now,
    );
  }

  const igCount = db.prepare("SELECT COUNT(*) AS count FROM instagram_dashboard").get() as {
    count: number;
  };
  if (igCount.count === 0) {
    db.prepare(
      `INSERT INTO instagram_dashboard (
        id, followers, total_views, total_reach, total_shares, total_saves,
        total_likes, total_comments, median_views, posts_count, non_follower_pct,
        profile_visits, period_start, period_end, source_label, notes, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      3500,
      343700,
      null,
      12563,
      null,
      null,
      null,
      4450,
      26,
      null,
      null,
      "2026-08-24",
      "2026-11-24",
      "Instagram Professional Dashboard (Manual Snapshot)",
      "Recovered creator snapshot (24 Aug – 24 Nov 2026). Enter Total Reach, Total Saves, Likes, and Non-Follower % anytime from the separate Admin Website.",
      1795540722,
    );

    db.prepare(
      `INSERT INTO metric_history (
        id, label, followers, total_views, total_reach, total_shares, total_saves, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run("seed-nov-2026", "Nov 2026 Snapshot", 3500, 343700, null, 12563, null, 1795540722);
  }

  const platCount = db.prepare("SELECT COUNT(*) AS count FROM other_platforms").get() as {
    count: number;
  };
  if (platCount.count === 0) {
    db.prepare(
      `INSERT INTO other_platforms (
        platform, display_name, handle, url, followers, views, content_count,
        highlight_label, source_label, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "youtube",
      "YouTube",
      "@rexerkhela",
      "https://www.youtube.com/@rexerkhela",
      847,
      20947,
      54,
      "Gameplay, streams & long-form stories",
      "Channel snapshot · 27 Dec 2026",
      1798329600,
    );

    db.prepare(
      `INSERT INTO other_platforms (
        platform, display_name, handle, url, followers, views, content_count,
        highlight_label, source_label, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "discord",
      "Discord Community",
      "Bangla Gamers",
      "https://discord.gg/banglagamers",
      null,
      null,
      null,
      "Bangaliana SMP Community Hub",
      "Active community world",
      now,
    );
  }

  const portfolioCount = db.prepare("SELECT COUNT(*) AS count FROM portfolio_items").get() as {
    count: number;
  };
  if (portfolioCount.count === 0) {
    const items = [
      {
        id: "showcase-story-reel",
        title: "Bengali Gaming Storytelling Reel",
        category: "Reels",
        format_label: "Instagram Reel · 9:16",
        instagram_url: "https://www.instagram.com/rexerkhela/",
        caption:
          "High-retention Bengali voiceover + tight kinetic cuts engineered to drive shares in group chats.",
        hook_summary: "0–3s visual hook + comedic Bengali commentary + loop ending.",
        brand_partner: "Creator Original",
        accent: "pink",
        featured: 1,
        sort_order: 1,
      },
      {
        id: "showcase-smp-lore",
        title: "Bangaliana SMP Community Arc",
        category: "SMP & Community",
        format_label: "Multi-Platform Lore Drop",
        instagram_url: "https://www.instagram.com/rexerkhela/",
        caption:
          "Multiplayer world events uniting Bangla Gamers players across Instagram Reels, YouTube & Discord.",
        hook_summary: "Live server event distilled into shareable vertical highlights.",
        brand_partner: "Bangla Gamers SMP",
        accent: "teal",
        featured: 1,
        sort_order: 2,
      },
      {
        id: "showcase-brand-ugc",
        title: "Native Gaming Gear / App Integration",
        category: "Brand Collabs",
        format_label: "Sponsored Reel + 2 Stories",
        instagram_url: "https://www.instagram.com/rexerkhela/",
        caption:
          "Gameplay-first integration where the product solves a real in-match problem instead of a scripted ad break.",
        hook_summary: "Gameplay challenge -> native product moment -> Story swipe link.",
        brand_partner: "Brand Format Blueprint",
        accent: "yellow",
        featured: 1,
        sort_order: 3,
      },
    ];

    const insertItem = db.prepare(
      `INSERT INTO portfolio_items (
        id, title, category, format_label, instagram_url, caption, hook_summary,
        brand_partner, views, reach, shares, saves, likes, posted_date, accent,
        featured, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, '', ?, ?, ?, ?)`,
    );

    for (const item of items) {
      insertItem.run(
        item.id,
        item.title,
        item.category,
        item.format_label,
        item.instagram_url,
        item.caption,
        item.hook_summary,
        item.brand_partner,
        item.accent,
        item.featured,
        item.sort_order,
        now,
      );
    }
  }

  const planCount = db.prepare("SELECT COUNT(*) AS count FROM partnership_plans").get() as {
    count: number;
  };
  if (planCount.count === 0) {
    const plans = [
      {
        id: "reel",
        title: "Instagram Reel",
        tagline: "Short-form hero integration",
        description:
          "A dedicated short-form Bengali gaming or creator integration built for shares and saves.",
        deliverables: [
          "1 custom 30–60s Instagram Reel on @rexerkhela",
          "Bengali hook & organic gameplay script",
          "Pinned comment + brand tag & tracking link",
        ],
        price_inr: 1999,
        featured: 0,
        sort_order: 1,
      },
      {
        id: "reel-story",
        title: "Reel + 2 Stories",
        tagline: "Most popular conversion bundle",
        description:
          "A flagship Reel reinforced by two interactive Instagram Stories with direct link stickers.",
        deliverables: [
          "1 dedicated Instagram Reel on @rexerkhela",
          "2 high-intent Stories with CTA link sticker",
          "Manual 7-day Insights screenshot report",
        ],
        price_inr: 2999,
        featured: 1,
        sort_order: 2,
      },
      {
        id: "ugc",
        title: "UGC Gameplay Clip",
        tagline: "Ready for brand ad channels",
        description:
          "A raw or edited gameplay-first creator video delivered cleanly for your brand's own feed or ads.",
        deliverables: [
          "1 vertical 9:16 edited UGC video file",
          "Custom Bengali or English voiceover",
          "30-day organic brand usage rights",
        ],
        price_inr: 1499,
        featured: 0,
        sort_order: 3,
      },
      {
        id: "smp",
        title: "Bangaliana SMP Activation",
        tagline: "Deep community world takeover",
        description:
          "A multi-touch community-led activation inside Bangaliana SMP with Discord & Reels amplification.",
        deliverables: [
          "In-game custom event or branded questline",
          "Instagram Reel + Discord announcement ping",
          "Community participation highlight recap",
        ],
        price_inr: 4999,
        featured: 0,
        sort_order: 4,
      },
    ];

    const insertPlan = db.prepare(
      `INSERT INTO partnership_plans (
        id, title, tagline, description, deliverables_json, price_inr, featured, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const plan of plans) {
      insertPlan.run(
        plan.id,
        plan.title,
        plan.tagline,
        plan.description,
        JSON.stringify(plan.deliverables),
        plan.price_inr,
        plan.featured,
        plan.sort_order,
      );
    }
  }
}
