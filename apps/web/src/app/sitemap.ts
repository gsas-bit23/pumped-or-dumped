import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "always", priority: 1 },
    { url: `${base}/study`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/calls`, lastModified: now, changeFrequency: "hourly", priority: 0.6 },
    { url: `${base}/docs`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
  ];
}
