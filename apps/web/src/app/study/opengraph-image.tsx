import { ImageResponse } from "next/og";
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
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#070d1f", color: "#eef2ff", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
          <div style={{ fontSize: 64, fontWeight: 900, color: "#b8f53a" }}>POD</div>
          <div style={{ fontSize: 28, color: "#8a97c2" }}>What happens after a pump.fun token graduates?</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, fontSize: 84, fontWeight: 900, lineHeight: 1.05 }}>
          <div style={{ color: "#b8f53a" }}>{`${p.toFixed(0)}% PUMPED`}</div>
          <div style={{ color: "#ff3d9a" }}>{`${(100 - p).toFixed(0)}% DUMPED`}</div>
        </div>
        <div style={{ display: "flex", height: 26, marginTop: 24, borderRadius: 26, overflow: "hidden" }}>
          <div style={{ width: `${p}%`, background: "#63a10c" }} />
          <div style={{ flex: 1, background: "#f2449b", marginLeft: 4 }} />
        </div>
        <div style={{ display: "flex", gap: 50, marginTop: 40, fontSize: 34, color: "#eef2ff" }}>
          <div>{`${s.judged} graduates`}</div>
          <div>{`median 1h ${ret(s.medRet1h)}`}</div>
          <div>{`median 24h ${ret(s.medRet24h)}`}</div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 24, color: "#8a97c2", display: "flex" }}>PUMPED = price 1h after graduation above graduation price · Data by Coingecko API</div>
      </div>
    ),
    size,
  );
}
