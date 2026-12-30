import type { SiteContent } from "../types/content";

export async function loadContent(): Promise<SiteContent> {
  const res = await fetch("/content.json", { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`Could not load content.json (HTTP ${res.status})`);
  }
  return (await res.json()) as SiteContent;
}
