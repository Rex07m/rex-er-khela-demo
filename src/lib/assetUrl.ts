const RAW_BASE = import.meta.env.BASE_URL || "/";

/** Normalized base URL always starting and ending with `/` (e.g. `/` or `/rex-er-khela-demo/`). */
export const APP_BASE = RAW_BASE.endsWith("/") ? RAW_BASE : `${RAW_BASE}/`;

/**
 * Resolves a public static asset path cleanly whether hosted at root `/`
 * (local dev, Cloudflare Pages) or under a GitHub Pages repository subpath (`/repo-name/`).
 */
export function assetUrl(path: string): string {
  if (!path || /^(https?:|data:|blob:)/i.test(path)) return path;
  const clean = path.replace(/^\/+/, "");
  return `${APP_BASE}${clean}`;
}
