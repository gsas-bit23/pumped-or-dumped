import { ImageResponse } from "next/og";
import { OgBrand, ogFonts } from "@/lib/og";

export const alt = "POD — watch the pump.fun race before you ape in";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Site-wide share card: no numbers (they would go stale), just the idea. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#2637d4", color: "#ffffff", padding: 64, fontFamily: "Rubik", position: "relative" }}>
        <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 80, display: "flex", flexWrap: "wrap" }}>
          {Array.from({ length: 2 * 16 }, (_, i) => (
            <div key={i} style={{ width: 40, height: 40, background: (Math.floor(i / 2) + i) % 2 ? "#0f1330" : "#ffffff" }} />
          ))}
        </div>
        <OgBrand onDark size={84} />
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44, fontFamily: "Bungee", fontSize: 84, lineHeight: 1.08 }}>
          <div>WATCH THE RACE</div>
          <div style={{ display: "flex", gap: 24 }}>
            <span>BEFORE YOU</span>
            <span style={{ background: "#ffd23f", color: "#0f1330", padding: "0 18px", borderRadius: 14 }}>APE IN.</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 44 }}>
          <div style={{ fontFamily: "Bungee", fontSize: 38, color: "#13c76f", border: "6px solid #13c76f", borderRadius: 12, padding: "4px 16px", transform: "rotate(-6deg)" }}>PUMPED</div>
          <div style={{ fontFamily: "Bungee", fontSize: 38, color: "#ff8aa0", border: "6px solid #ff8aa0", borderRadius: 12, padding: "4px 16px", transform: "rotate(4deg)" }}>DUMPED</div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 26, opacity: 0.9, display: "flex" }}>Live pump.fun race · free practice calls · Data by Coingecko API</div>
      </div>
    ),
    { ...size, fonts: ogFonts() },
  );
}
