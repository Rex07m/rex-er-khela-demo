export interface PillarItem {
  title: string;
  description: string;
  tag: string;
}

export interface FormatMixItem {
  label: string;
  pct: number;
}

export interface GalleryItem {
  id: string;
  title: string;
  format: string;
  category: string;
  caption: string;
  hook: string;
  image: string;
  instagramUrl: string;
}

export interface BrandHighlight {
  partner: string;
  role: string;
  summary: string;
  link: string;
  linkLabel: string;
}

export interface ServicePackage {
  id: string;
  title: string;
  tagline: string;
  priceLabel: string;
  featured: boolean;
  deliverables: string[];
}

export interface YouTubeVideoInsight {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  views: number;
  likes: number;
  comments: number;
  durationSec: number;
  isShort: boolean;
  url: string;
}

export interface SiteContent {
  brand: {
    creatorName: string;
    brandName: string;
    bengaliName: string;
    handle: string;
    tagline: string;
    badge: string;
    heroHeadlineTop: string;
    heroHeadlineAccent: string;
    heroIntro: string;
    creatorStory: string;
    primaryNiche: string;
    languages: string;
    region: string;
    avatar: string;
    mediaKitPdf: string;
    socials: {
      instagram: string;
      youtube: string;
      discord: string;
    };
  };
  pillars: PillarItem[];
  stats: {
    instagram: {
      snapshotLabel: string;
      note: string;
      followers: number;
      medianViews: number;
      postsCount: number;
      reach: number | null;
      saves: number | null;
      engagementRatePct: number | null;
    };
    youtube: {
      snapshotLabel: string;
      syncMode?: "manual" | "youtube-api-v3";
      lastSyncedIso?: string | null;
      channelId?: string | null;
      handle?: string;
      subscribers: number;
      totalViews: number;
      videosCount: number;
      avgRecentViews?: number | null;
      medianRecentViews?: number | null;
      engagementRatePct?: number | null;
      topVideo?: YouTubeVideoInsight | null;
      recentVideos?: YouTubeVideoInsight[];
      url: string;
    };
    formatMix: FormatMixItem[];
    demographics: {
      configured: boolean;
      peakHours: string;
      note: string;
      topRegions: Array<{ label: string; pct: number }>;
      ageBrackets: Array<{ label: string; pct: number }>;
    };
  };
  gallery: GalleryItem[];
  brandWork: {
    intro: string;
    highlights: BrandHighlight[];
  };
  services: ServicePackage[];
  contact: {
    email: string;
    responseNote: string;
    web3formsAccessKey: string;
    web3formsEndpoint: string;
  };
  game: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    phase1Notice: string;
  };
}
