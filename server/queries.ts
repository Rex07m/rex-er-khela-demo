import { db } from "./db.js";

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getFullSitePayload() {
  const profileRow = db.prepare("SELECT * FROM site_profile WHERE id = 1").get() as Record<
    string,
    unknown
  >;

  const igRow = db.prepare("SELECT * FROM instagram_dashboard WHERE id = 1").get() as Record<
    string,
    unknown
  >;

  const historyRows = db
    .prepare("SELECT * FROM metric_history ORDER BY recorded_at ASC")
    .all() as Array<Record<string, unknown>>;

  const platformRows = db
    .prepare("SELECT * FROM other_platforms ORDER BY platform ASC")
    .all() as Array<Record<string, unknown>>;

  const portfolioRows = db
    .prepare("SELECT * FROM portfolio_items ORDER BY featured DESC, sort_order ASC, created_at DESC")
    .all() as Array<Record<string, unknown>>;

  const planRows = db
    .prepare("SELECT * FROM partnership_plans ORDER BY sort_order ASC")
    .all() as Array<Record<string, unknown>>;

  return {
    profile: {
      creatorName: String(profileRow.creator_name),
      brandName: String(profileRow.brand_name),
      handle: String(profileRow.handle),
      tagline: String(profileRow.tagline),
      heroHeadlineTop: String(profileRow.hero_headline_top),
      heroHeadlineAccent: String(profileRow.hero_headline_accent),
      heroIntro: String(profileRow.hero_intro),
      creatorStory: String(profileRow.creator_story),
      levelBadge: String(profileRow.level_badge),
      primaryNiche: String(profileRow.primary_niche),
      subNiches: parseJson<string[]>(String(profileRow.sub_niches_json), []),
      primaryLanguage: String(profileRow.primary_language),
      audienceRegion: String(profileRow.audience_region),
      contactEmail: String(profileRow.contact_email),
      instagramUrl: String(profileRow.instagram_url),
      youtubeUrl: String(profileRow.youtube_url),
      discordUrl: String(profileRow.discord_url),
      communityName: String(profileRow.community_name),
      contentPillars: parseJson<Array<{ title: string; description: string; accent: string }>>(
        String(profileRow.content_pillars_json),
        [],
      ),
      formatMix: parseJson<Array<{ label: string; pct: number }>>(
        String(profileRow.format_mix_json),
        [],
      ),
      demographics: parseJson<{
        configured: boolean;
        note: string;
        topRegions: Array<{ label: string; pct: number }>;
        ageBrackets: Array<{ label: string; pct: number }>;
        genderSplit: { menPct: number; womenPct: number };
        peakHours: string;
      }>(String(profileRow.demographics_json), {
        configured: false,
        note: "",
        topRegions: [],
        ageBrackets: [],
        genderSplit: { menPct: 0, womenPct: 0 },
        peakHours: "",
      }),
      updatedAt: Number(profileRow.updated_at),
    },
    instagram: {
      followers: Number(igRow.followers ?? 0),
      totalReach: igRow.total_reach == null ? null : Number(igRow.total_reach),
      totalSaves: igRow.total_saves == null ? null : Number(igRow.total_saves),
      totalLikes: igRow.total_likes == null ? null : Number(igRow.total_likes),
      totalComments: igRow.total_comments == null ? null : Number(igRow.total_comments),
      postsCount: Number(igRow.posts_count ?? 0),
      nonFollowerPct: igRow.non_follower_pct == null ? null : Number(igRow.non_follower_pct),
      profileVisits: igRow.profile_visits == null ? null : Number(igRow.profile_visits),
      periodStart: String(igRow.period_start ?? ""),
      periodEnd: String(igRow.period_end ?? ""),
      sourceLabel: String(igRow.source_label ?? ""),
      notes: String(igRow.notes ?? ""),
      updatedAt: Number(igRow.updated_at ?? 0),
    },
    history: historyRows.map((row) => ({
      id: String(row.id),
      label: String(row.label),
      followers: Number(row.followers),
      totalReach: row.total_reach == null ? null : Number(row.total_reach),
      totalSaves: row.total_saves == null ? null : Number(row.total_saves),
      recordedAt: Number(row.recorded_at),
    })),
    platforms: platformRows.map((row) => ({
      platform: String(row.platform),
      displayName: String(row.display_name),
      handle: String(row.handle),
      url: String(row.url),
      followers: row.followers == null ? null : Number(row.followers),
      contentCount: row.content_count == null ? null : Number(row.content_count),
      highlightLabel: String(row.highlight_label ?? ""),
      sourceLabel: String(row.source_label ?? ""),
      updatedAt: Number(row.updated_at),
    })),
    portfolioItems: portfolioRows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      category: String(row.category),
      formatLabel: String(row.format_label),
      instagramUrl: String(row.instagram_url ?? ""),
      caption: String(row.caption),
      hookSummary: String(row.hook_summary ?? ""),
      brandPartner: String(row.brand_partner ?? ""),
      reach: row.reach == null ? null : Number(row.reach),
      saves: row.saves == null ? null : Number(row.saves),
      likes: row.likes == null ? null : Number(row.likes),
      postedDate: String(row.posted_date ?? ""),
      accent: String(row.accent ?? "yellow"),
      featured: Boolean(row.featured),
      sortOrder: Number(row.sort_order ?? 0),
    })),
    plans: planRows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      tagline: String(row.tagline),
      description: String(row.description),
      deliverables: parseJson<string[]>(String(row.deliverables_json), []),
      priceInr: Number(row.price_inr),
      featured: Boolean(row.featured),
      sortOrder: Number(row.sort_order ?? 0),
    })),
  };
}
