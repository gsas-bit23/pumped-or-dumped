import { podMarkDataUri } from "@/lib/brand";
import { ogFontFiles } from "@/lib/fonts/og-fonts";

/** Fonts for next/og ImageResponse: Rubik (text, first = default) + Bungee (display), matching the site. */
export const ogFonts = ogFontFiles;

/** POD lockup for share cards: checkered-flag mark + POD wordmark + PUMPED OR DUMPED. */
export function OgBrand({ onDark = false, size = 76 }: { onDark?: boolean; size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.24) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={podMarkDataUri({ id: "og", bg: onDark ? "none" : "tile" })} width={size} height={size} alt="" />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: "Bungee", fontSize: size * 0.72, lineHeight: 1, color: onDark ? "#ffffff" : "#0f1330" }}>POD</div>
        <div style={{ display: "flex", gap: size * 0.12, marginTop: size * 0.08, fontSize: size * 0.21, fontWeight: 800, letterSpacing: size * 0.03 }}>
          <span style={{ color: onDark ? "#7df0b0" : "#04784a" }}>PUMPED</span>
          <span style={{ color: onDark ? "rgba(255,255,255,0.75)" : "#555c80" }}>OR</span>
          <span style={{ color: onDark ? "#ffb3c1" : "#c8133c" }}>DUMPED</span>
        </div>
      </div>
    </div>
  );
}
