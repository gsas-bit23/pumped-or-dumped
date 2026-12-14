import { ImageResponse } from "next/og";
import { sel } from "@/lib/db";
import { dur, ipfsGateway, isMint, ret, sym } from "@/lib/format";

export const alt = "POD token card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const [g] = isMint(mint)
    ? await sel<{ symbol: string | null; image: string | null; ttg_s: number | null; ret_1h: number | null; verdict: string | null }>(
        `pod_graduations?mint=eq.${mint}&select=symbol,image,ttg_s,ret_1h,verdict`, 60).catch(() => [])
    : [];
  const [t] = !g && isMint(mint)
    ? await sel<{ symbol: string | null; image: string | null; progress: number | null }>(`pod_tokens?mint=eq.${mint}&select=symbol,image,progress`, 30).catch(() => [])
    : [];
  const s = sym(g?.symbol ?? t?.symbol);
  const image = g?.image ?? t?.image;
  const logo = image ? `https://wsrv.nl/?url=${encodeURIComponent(ipfsGateway(image))}&w=240&h=240&fit=cover&output=png` : null;
  const verdict = g?.verdict;
  const color = verdict === "PUMPED" ? "#04784a" : verdict === "DUMPED" ? "#c8133c" : "#555c80";
  const line1 = g ? (g.ttg_s != null ? `Graduated in ${dur(g.ttg_s)}` : "Graduated") : `Race to graduation: ${(t?.progress ?? 0).toFixed(0)}%`;
  const line2 = g ? (verdict ? `${verdict} ${ret(g.ret_1h)} in 1h` : "Verdict pending") : "Still racing";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f3f5fb", color: "#0f1330", borderTop: "28px solid #2637d4", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
          <div style={{ fontSize: 64, fontWeight: 900, color: "#2637d4" }}>POD</div>
          <div style={{ fontSize: 28, color: "#555c80" }}>Pumped or Dumped</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 48, marginTop: 60 }}>
          <div style={{ width: 240, height: 240, borderRadius: 240, border: "16px solid #0f1330", display: "flex", overflow: "hidden", background: "#e7ebf6" }}>
            {logo ? <img src={logo} width={208} height={208} style={{ objectFit: "cover" }} alt="" /> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 88, fontWeight: 900 }}>{`$${s.slice(0, 12)}`}</div>
            <div style={{ fontSize: 44, color: "#0f1330" }}>{line1}</div>
            <div style={{ fontSize: 52, fontWeight: 900, color }}>{line2}</div>
          </div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 24, color: "#555c80", display: "flex" }}>Data by Coingecko API · curve data from Solana</div>
      </div>
    ),
    size,
  );
}
