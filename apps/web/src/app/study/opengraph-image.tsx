import { ImageResponse } from "next/og";
import { OgBrand, ogFonts } from "@/lib/og";
import { studySummary } from "@/lib/study";
import { ret } from "@/lib/format";

export const alt = "POD survival study";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 300;

export default async function Image() {
  const s = await studySummary();
  const p = s.pumpedPct ?? 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f3f5fb", color: "#0f1330", borderTop: "28px solid #2637d4", padding: 64, fontFamily: "Rubik" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <OgBrand size={64} />
          <div style={{ fontSize: 28, color: "#555c80", maxWidth: 720, textAlign: "right", display: "flex" }}>What happens after a pump.fun coin graduates?</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 40, fontFamily: "Bungee", fontSize: 80, lineHeight: 1.08 }}>
          <div style={{ color: "#04784a" }}>{`${p.toFixed(0)}% PUMPED`}</div>
          <div style={{ color: "#c8133c" }}>{`${(100 - p).toFixed(0)}% DUMPED`}</div>
        </div>
        <div style={{ display: "flex", height: 26, marginTop: 24, borderRadius: 26, overflow: "hidden" }}>
          <div style={{ width: `${p}%`, background: "#0e9a55" }} />
          <div style={{ flex: 1, background: "#ff4f8f", marginLeft: 4 }} />
        </div>
        <div style={{ display: "flex", gap: 50, marginTop: 40, fontSize: 34, fontWeight: 800, color: "#0f1330" }}>
          <div>{`${s.judged} graduates`}</div>
          <div>{`median 1h ${ret(s.medRet1h)}`}</div>
          <div>{`median 24h ${ret(s.medRet24h)}`}</div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 24, color: "#555c80", display: "flex" }}>PUMPED = price 1 hour after graduating is above its first price · Data by Coingecko API</div>
      </div>
    ),
    { ...size, fonts: ogFonts() },
  );
}
