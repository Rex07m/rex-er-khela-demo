export type PageKey =
  | "start"
  | "home"
  | "about"
  | "stats"
  | "gallery"
  | "brand-work"
  | "services"
  | "contact";

export interface PageRouteMeta {
  key: PageKey;
  label: string;
  shortLabel: string;
  path: string;
  docTitle: string;
  transitionTitle: string;
  transitionImage: string;
  transitionBg: string;
  summary: string;
}

export const PAGE_ROUTES: Record<PageKey, PageRouteMeta> = {
  start: {
    key: "start",
    label: "Start",
    shortLabel: "Start",
    path: "/",
    docTitle: "REX ER KHELA · রেক্স এর খেলা — Interactive Start",
    transitionTitle: "REX PLAYGROUND",
    transitionImage: "/assets/rex-creator-optimized.jpg",
    transitionBg: "#0d0814",
    summary: "Interactive ScrollExpand intro, draggable stickers, and Hype Meter.",
  },
  home: {
    key: "home",
    label: "Home",
    shortLabel: "Home",
    path: "/home",
    docTitle: "Home · REX ER KHELA — 3D Creator Portfolio",
    transitionTitle: "HOME",
    transitionImage: "/assets/rex-og.png",
    transitionBg: "#16070d",
    summary: "Creator overview, live stats snapshot, and 3D Arena launchpad.",
  },
  about: {
    key: "about",
    label: "About",
    shortLabel: "About",
    path: "/about",
    docTitle: "About Pritam Das · REX ER KHELA",
    transitionTitle: "ABOUT REX",
    transitionImage: "/assets/rex-creator-optimized.jpg",
    transitionBg: "#100818",
    summary: "Holographic creator card, Bengali gaming story, and content pillars.",
  },
  stats: {
    key: "stats",
    label: "Stats",
    shortLabel: "Stats",
    path: "/stats",
    docTitle: "Verified Audience Stats · REX ER KHELA",
    transitionTitle: "STATS KIT",
    transitionImage: "/assets/rex-og.png",
    transitionBg: "#061118",
    summary: "Real dated Instagram Insights, format mix, and YouTube metrics.",
  },
  gallery: {
    key: "gallery",
    label: "Gallery",
    shortLabel: "Gallery",
    path: "/gallery",
    docTitle: "Content Gallery · REX ER KHELA",
    transitionTitle: "GALLERY",
    transitionImage: "/assets/rex-creator-optimized.jpg",
    transitionBg: "#150711",
    summary: "Featured 9:16 Bengali gaming Reels, SMP lore, and 3D tilt cards.",
  },
  "brand-work": {
    key: "brand-work",
    label: "Brand Work",
    shortLabel: "Work",
    path: "/brand-work",
    docTitle: "Brand Work & Community · REX ER KHELA",
    transitionTitle: "BRAND WORK",
    transitionImage: "/assets/rex-og.png",
    transitionBg: "#14090c",
    summary: "Bangaliana SMP community hub and creator-native brand blueprints.",
  },
  services: {
    key: "services",
    label: "Services",
    shortLabel: "Services",
    path: "/services",
    docTitle: "Services & Rates · REX ER KHELA",
    transitionTitle: "PACKAGES",
    transitionImage: "/assets/rex-og.png",
    transitionBg: "#18080e",
    summary: "Partnership packages, Reel bundles, UGC clips, and SMP activations.",
  },
  contact: {
    key: "contact",
    label: "Contact",
    shortLabel: "Contact",
    path: "/contact",
    docTitle: "Contact & Media Kit · REX ER KHELA",
    transitionTitle: "CONTACT",
    transitionImage: "/assets/rex-creator-optimized.jpg",
    transitionBg: "#081219",
    summary: "Campaign inquiry form, direct email, social channels, and PDF kit.",
  },
};

export const INNER_PAGE_ORDER: PageKey[] = [
  "home",
  "about",
  "stats",
  "gallery",
  "brand-work",
  "services",
  "contact",
];

const PATH_TO_PAGE = new Map<string, PageKey>(
  Object.values(PAGE_ROUTES).map((route) => [route.path, route.key]),
);

export function resolvePageFromLocation(loc: Pick<Location, "pathname" | "hash">): PageKey {
  const hashKey = loc.hash.replace(/^#/, "").trim().toLowerCase();
  if (hashKey === "top") return "home";
  if (hashKey in PAGE_ROUTES) return hashKey as PageKey;

  const normalizedPath = loc.pathname.replace(/\/+$/, "") || "/";
  return PATH_TO_PAGE.get(normalizedPath) ?? "start";
}
