export interface ContentPillar {
  title: string;
  description: string;
  accent: "yellow" | "pink" | "teal";
}

export interface LabelPct {
  label: string;
  pct: number;
}

export interface AudienceDemographics {
  configured: boolean;
  note: string;
  topRegions: LabelPct[];
  ageBrackets: LabelPct[];
  genderSplit: {
    menPct: number;
    womenPct: number;
  };
  peakHours: string;
}

export interface SiteProfile {
  creatorName: string;
  brandName: string;
  handle: string;
  tagline: string;
  heroHeadlineTop: string;
  heroHeadlineAccent: string;
  heroIntro: string;
  creatorStory: string;
  levelBadge: string;
  primaryNiche: string;
  subNiches: string[];
  primaryLanguage: string;
  audienceRegion: string;
  contactEmail: string;
  instagramUrl: string;
  youtubeUrl: string;
  discordUrl: string;
  communityName: string;
  contentPillars: ContentPillar[];
  formatMix: LabelPct[];
  demographics: AudienceDemographics;
  updatedAt: number;
}

export interface InstagramDashboard {
  followers: number;
  totalReach: number | null;
  totalSaves: number | null;
  totalLikes: number | null;
  totalComments: number | null;
  postsCount: number;
  nonFollowerPct: number | null;
  profileVisits: number | null;
  periodStart: string;
  periodEnd: string;
  sourceLabel: string;
  notes: string;
  updatedAt: number;
}

export interface HistoryEntry {
  id: string;
  label: string;
  followers: number;
  totalReach: number | null;
  totalSaves: number | null;
  recordedAt: number;
}

export interface PlatformStat {
  platform: string;
  displayName: string;
  handle: string;
  url: string;
  followers: number | null;
  contentCount: number | null;
  highlightLabel: string;
  sourceLabel: string;
  updatedAt: number;
}

export interface PortfolioItem {
  id: string;
  title: string;
  category: string;
  formatLabel: string;
  instagramUrl: string;
  caption: string;
  hookSummary: string;
  brandPartner: string;
  reach: number | null;
  saves: number | null;
  likes: number | null;
  postedDate: string;
  accent: "yellow" | "pink" | "teal";
  featured: boolean;
  sortOrder: number;
}

export interface PartnershipPlan {
  id: string;
  title: string;
  tagline: string;
  description: string;
  deliverables: string[];
  priceInr: number;
  featured: boolean;
  sortOrder: number;
}

export interface FullSitePayload {
  profile: SiteProfile;
  instagram: InstagramDashboard;
  history: HistoryEntry[];
  platforms: PlatformStat[];
  portfolioItems: PortfolioItem[];
  plans: PartnershipPlan[];
}

export interface InquiryRecord {
  id: string;
  name: string;
  email: string;
  brand: string;
  plan_type: "preset" | "custom";
  plan_id: string;
  plan_title: string;
  custom_deliverables_json: string;
  budget_inr: number;
  coupon_code?: string;
  discount_pct?: number;
  timeline: string;
  message: string;
  status: "new" | "reviewing" | "contacted" | "closed";
  owner_notes: string;
  email_sent: number;
  email_status: string;
  created_at: string;
}

export interface GameScoreRow {
  id: string;
  player_tag: string;
  mode: string;
  score: number;
  combo_max: number;
  level_reached: number;
  week_key: string;
  created_at: string;
}

export interface TournamentWinnerPublic {
  week_key: string;
  winner_tag: string;
  winning_score: number;
  level_reached: number;
  discount_pct: number;
  redeemed: number;
  awarded_at: string;
  claimable: number;
}

export interface TournamentStatePublic {
  weekKey: string;
  endsAt: string;
  discountPct: number;
  standings: GameScoreRow[];
  recentWinners: TournamentWinnerPublic[];
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  handle: string;
  bio: string;
}
