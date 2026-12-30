import type { SiteContent } from "../types/content";
import { assetUrl } from "./assetUrl";

export async function loadContent(): Promise<SiteContent> {
  const res = await fetch(assetUrl("/content.json"), { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`Could not load content.json (HTTP ${res.status})`);
  }
  const data = (await res.json()) as SiteContent;
  return {
    ...data,
    brand: {
      ...data.brand,
      avatar: assetUrl(data.brand.avatar),
      mediaKitPdf: assetUrl(data.brand.mediaKitPdf),
    },
    gallery: data.gallery.map((item) => ({
      ...item,
      image: assetUrl(item.image),
    })),
  };
}
