#!/usr/bin/env node
/**
 * REX ER KHELA — Automated YouTube Data API v3 Channel Insights Sync
 *
 * Fetches real live YouTube channel statistics + recent uploads (views, likes,
 * comments, Shorts vs long-form, average/median recent views, engagement rate,
 * and top recent upload) and updates ONLY `stats.youtube` inside `public/content.json`.
 *
 * Cost: 100% Free (~3 API quota units per run out of 10,000 free daily units).
 *
 * Environment variables:
 *   YOUTUBE_API_KEY         (Required) Free Google Cloud YouTube Data API v3 key
 *   YOUTUBE_CHANNEL_HANDLE  (Optional) Channel handle, defaults to content.json handle (@rexerkhela)
 *   YOUTUBE_CHANNEL_ID      (Optional) Explicit UC... channel ID (overrides handle lookup)
 *
 * Flags:
 *   --dry-run               Print fetched/computed YouTube insights without editing content.json
 *   --self-test             Run offline parser & metrics unit test (zero network required)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_PATH = path.resolve(__dirname, "..", "public", "content.json");
const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

/** Parse ISO 8601 YouTube duration (e.g. "PT1M24S", "PT58S", "PT1H2M3S") into seconds. */
export function parseIsoDurationSec(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  const days = Number(m[1] || 0);
  const hours = Number(m[2] || 0);
  const mins = Number(m[3] || 0);
  const secs = Number(m[4] || 0);
  return days * 86400 + hours * 3600 + mins * 60 + secs;
}

/** Format a Date cleanly in IST (Asia/Kolkata), e.g. "30 Dec 2026". */
export function formatSnapshotDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

/** Compute median of a numeric array. */
export function computeMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

/** Pick the sharpest available YouTube thumbnail URL. */
function pickThumbnail(thumbnails) {
  return (
    thumbnails?.maxres?.url ||
    thumbnails?.standard?.url ||
    thumbnails?.high?.url ||
    thumbnails?.medium?.url ||
    thumbnails?.default?.url ||
    ""
  );
}

/** Build the normalized `stats.youtube` payload from raw YouTube Data API responses. */
export function buildYouTubeStatsPayload({ channel, videos, fallbackUrl, now = new Date() }) {
  const stats = channel.statistics || {};
  const snippet = channel.snippet || {};
  const customUrl = snippet.customUrl
    ? snippet.customUrl.startsWith("@")
      ? snippet.customUrl
      : `@${snippet.customUrl}`
    : "@rexerkhela";

  const normalizedVideos = (videos || []).map((v) => {
    const vStats = v.statistics || {};
    const vSnippet = v.snippet || {};
    const durationSec = parseIsoDurationSec(v.contentDetails?.duration);
    const isShort = durationSec > 0 && durationSec <= 65;
    return {
      id: String(v.id),
      title: String(vSnippet.title || "Untitled Video").trim(),
      publishedAt: String(vSnippet.publishedAt || ""),
      thumbnail: pickThumbnail(vSnippet.thumbnails),
      views: Number(vStats.viewCount || 0),
      likes: Number(vStats.likeCount || 0),
      comments: Number(vStats.commentCount || 0),
      durationSec,
      isShort,
      url: isShort
        ? `https://www.youtube.com/shorts/${v.id}`
        : `https://www.youtube.com/watch?v=${v.id}`,
    };
  });

  const viewCounts = normalizedVideos.map((v) => v.views);
  const sumViews = viewCounts.reduce((acc, n) => acc + n, 0);
  const sumEngagements = normalizedVideos.reduce((acc, v) => acc + v.likes + v.comments, 0);

  const avgRecentViews =
    viewCounts.length > 0 ? Math.round(sumViews / viewCounts.length) : null;
  const medianRecentViews = computeMedian(viewCounts);
  const engagementRatePct =
    sumViews > 0 ? Number(((sumEngagements / sumViews) * 100).toFixed(2)) : null;

  const topVideo =
    normalizedVideos.length > 0
      ? normalizedVideos.reduce((best, cur) => (cur.views > best.views ? cur : best), normalizedVideos[0])
      : null;

  return {
    snapshotLabel: `YouTube Live Sync · ${formatSnapshotDate(now)}`,
    syncMode: "youtube-api-v3",
    lastSyncedIso: now.toISOString(),
    channelId: String(channel.id || ""),
    handle: customUrl,
    subscribers: Number(stats.subscriberCount || 0),
    totalViews: Number(stats.viewCount || 0),
    videosCount: Number(stats.videoCount || 0),
    avgRecentViews,
    medianRecentViews,
    engagementRatePct,
    topVideo,
    recentVideos: normalizedVideos.slice(0, 6),
    url: fallbackUrl || `https://www.youtube.com/${customUrl}`,
  };
}

/** Compare meaningful YouTube metrics ignoring timestamp churn when nothing changed. */
export function hasMeaningfulChange(prevYt, nextYt) {
  if (!prevYt) return true;
  const stripVolatile = (obj) => ({
    syncMode: obj.syncMode ?? null,
    channelId: obj.channelId ?? null,
    handle: obj.handle ?? null,
    subscribers: obj.subscribers,
    totalViews: obj.totalViews,
    videosCount: obj.videosCount,
    avgRecentViews: obj.avgRecentViews ?? null,
    medianRecentViews: obj.medianRecentViews ?? null,
    engagementRatePct: obj.engagementRatePct ?? null,
    topVideo: obj.topVideo ?? null,
    recentVideos: obj.recentVideos ?? [],
    url: obj.url,
  });
  return JSON.stringify(stripVolatile(prevYt)) !== JSON.stringify(stripVolatile(nextYt));
}

async function ytFetchJson(endpoint, params) {
  const url = new URL(`${YT_API_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const errBody = await res.json();
      detail = errBody?.error?.message ? ` — ${errBody.error.message}` : "";
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(`YouTube API ${endpoint} failed with HTTP ${res.status}${detail}`);
  }
  return res.json();
}

function runSelfTest() {
  const checks = [
    ["parseIsoDurationSec(PT58S)", parseIsoDurationSec("PT58S") === 58],
    ["parseIsoDurationSec(PT1M24S)", parseIsoDurationSec("PT1M24S") === 84],
    ["parseIsoDurationSec(PT1H2M3S)", parseIsoDurationSec("PT1H2M3S") === 3723],
    ["computeMedian odd", computeMedian([100, 900, 300]) === 300],
    ["computeMedian even", computeMedian([100, 200, 400, 900]) === 300],
  ];

  const sample = buildYouTubeStatsPayload({
    channel: {
      id: "UC_TEST_123",
      snippet: { customUrl: "@rexerkhela" },
      statistics: { subscriberCount: "910", viewCount: "24500", videoCount: "58" },
    },
    videos: [
      {
        id: "vid1",
        snippet: {
          title: "Bengali Minecraft Clutch",
          publishedAt: "2026-12-28T14:00:00Z",
          thumbnails: { high: { url: "https://i.ytimg.com/vi/vid1/hqdefault.jpg" } },
        },
        statistics: { viewCount: "1200", likeCount: "110", commentCount: "10" },
        contentDetails: { duration: "PT45S" },
      },
      {
        id: "vid2",
        snippet: {
          title: "Bangaliana SMP Episode 5",
          publishedAt: "2026-12-25T14:00:00Z",
          thumbnails: { maxres: { url: "https://i.ytimg.com/vi/vid2/maxresdefault.jpg" } },
        },
        statistics: { viewCount: "3800", likeCount: "260", commentCount: "20" },
        contentDetails: { duration: "PT11M12S" },
      },
    ],
    fallbackUrl: "https://www.youtube.com/@rexerkhela",
    now: new Date("2026-12-30T18:00:00Z"),
  });

  checks.push(
    ["subscribers parsed", sample.subscribers === 910],
    ["totalViews parsed", sample.totalViews === 24500],
    ["avgRecentViews", sample.avgRecentViews === 2500],
    ["medianRecentViews", sample.medianRecentViews === 2500],
    ["engagementRatePct", sample.engagementRatePct === 8],
    ["topVideo picked", sample.topVideo?.id === "vid2"],
    ["Short detection", sample.recentVideos[0].isShort === true && sample.recentVideos[1].isShort === false],
    ["no-op change detection", hasMeaningfulChange(sample, { ...sample, lastSyncedIso: "2026-12-31T00:00:00Z" }) === false],
    ["real change detection", hasMeaningfulChange(sample, { ...sample, subscribers: 911 }) === true],
  );

  const failed = checks.filter(([, ok]) => !ok);
  if (failed.length > 0) {
    console.error("Self-test failed:", failed.map(([name]) => name).join(", "));
    process.exit(1);
  }
  console.log(`All ${checks.length} YouTube sync self-tests passed!`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--self-test")) {
    runSelfTest();
    return;
  }

  const dryRun = args.has("--dry-run");
  const apiKey = (process.env.YOUTUBE_API_KEY || "").trim();

  if (!apiKey) {
    const setupMsg = [
      "Missing YOUTUBE_API_KEY environment variable.",
      "How to set it up for free (takes ~1 minute):",
      "1. Open https://console.cloud.google.com/ -> create/select a project -> Enable 'YouTube Data API v3'.",
      "2. Go to APIs & Services -> Credentials -> Create Credentials -> API key.",
      "3. In GitHub repo Settings -> Secrets and variables -> Actions -> New repository secret:",
      "   Name: YOUTUBE_API_KEY   Value: <your API key>",
      "4. Re-run the 'Sync YouTube Channel Insights' workflow (or run locally with YOUTUBE_API_KEY=... npm run sync:youtube).",
    ].join("\n");

    if (process.env.GITHUB_EVENT_NAME === "schedule") {
      console.log("::warning::YOUTUBE_API_KEY secret is not configured yet — skipping scheduled sync cleanly.");
      console.log(setupMsg);
      return;
    }
    console.error(setupMsg);
    process.exit(1);
  }

  const rawContent = fs.readFileSync(CONTENT_PATH, "utf8");
  const content = JSON.parse(rawContent);

  const configuredHandle = (
    process.env.YOUTUBE_CHANNEL_HANDLE ||
    content?.stats?.youtube?.handle ||
    content?.brand?.handle ||
    "@rexerkhela"
  ).trim();
  const configuredChannelId = (
    process.env.YOUTUBE_CHANNEL_ID ||
    content?.stats?.youtube?.channelId ||
    ""
  ).trim();

  // 1. Fetch Channel Stats & Uploads Playlist ID (1 quota unit)
  const channelParams = {
    part: "snippet,statistics,contentDetails",
    key: apiKey,
  };
  if (configuredChannelId) {
    channelParams.id = configuredChannelId;
  } else {
    channelParams.forHandle = configuredHandle.replace(/^@/, "");
  }

  const channelRes = await ytFetchJson("channels", channelParams);
  const channel = channelRes?.items?.[0];
  if (!channel) {
    throw new Error(
      `No YouTube channel found for ${configuredChannelId ? `id=${configuredChannelId}` : `handle=${configuredHandle}`}.`,
    );
  }

  // 2. Fetch Latest 12 Uploads from Channel Uploads Playlist (1 quota unit)
  const uploadsPlaylistId = channel?.contentDetails?.relatedPlaylists?.uploads;
  let videoItems = [];
  if (uploadsPlaylistId) {
    const playlistRes = await ytFetchJson("playlistItems", {
      part: "contentDetails",
      playlistId: uploadsPlaylistId,
      maxResults: 12,
      key: apiKey,
    });
    const videoIds = (playlistRes?.items || [])
      .map((item) => item?.contentDetails?.videoId)
      .filter(Boolean);

    // 3. Fetch Full Per-Video Stats & Duration (1 quota unit)
    if (videoIds.length > 0) {
      const videosRes = await ytFetchJson("videos", {
        part: "snippet,statistics,contentDetails",
        id: videoIds.join(","),
        key: apiKey,
      });
      videoItems = videosRes?.items || [];
    }
  }

  const nextYoutube = buildYouTubeStatsPayload({
    channel,
    videos: videoItems,
    fallbackUrl: content?.stats?.youtube?.url || content?.brand?.socials?.youtube,
  });

  const changed = hasMeaningfulChange(content?.stats?.youtube, nextYoutube);

  console.log(
    `YouTube channel synced: ${nextYoutube.handle} (${nextYoutube.channelId}) | ` +
      `Subs: ${nextYoutube.subscribers} | Views: ${nextYoutube.totalViews} | ` +
      `Videos: ${nextYoutube.videosCount} | Recent fetched: ${nextYoutube.recentVideos.length} | ` +
      `Changed: ${changed}`,
  );

  if (dryRun) {
    console.log(JSON.stringify(nextYoutube, null, 2));
    return;
  }

  if (!changed) {
    console.log("YouTube stats unchanged since last sync — skipping content.json write.");
    return;
  }

  content.stats.youtube = nextYoutube;
  fs.writeFileSync(CONTENT_PATH, `${JSON.stringify(content, null, 2)}\n`, "utf8");
  console.log(`Updated ${CONTENT_PATH}`);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error("YouTube sync failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
