import type { MetadataRoute } from "next";
import { SITE_DESC } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "POD: Pumped or Dumped",
    short_name: "POD",
    description: SITE_DESC,
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5fb",
    theme_color: "#2637d4",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
