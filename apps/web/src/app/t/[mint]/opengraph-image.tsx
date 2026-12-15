import { ImageResponse } from "next/og";
import { OgBrand, ogFonts } from "@/lib/og";
import { sel } from "@/lib/db";
import { dur, ipfsGateway, isMint, ret, short, sym } from "@/lib/format";

export const alt = "POD token card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const [g] = isMint(mint)
    ? await sel<{ symbol: string | null; image: string | null; ttg_s: number | null; ret_1h: number | null; verdict: string | null; note: string | null }>(
        `pod_graduations?mint=eq.${mint}&select=symbol,image,ttg_s,ret_1h,verdict,note`, 60).catch(() => [])
    : [];
  const [t] = !g && isMint(mint)
    ? await sel<{ symbol: string | null; image: string | null; progress: number | null; status: string | null }>(`pod_tokens?mint=eq.${mint}&select=symbol,image,progress,status`, 30).catch(() => [])
    : [];
  const rawSym = g?.symbol ?? t?.symbol;
  const heading = rawSym ? `$${sym(rawSym).slice(0, 12)}` : !g && !t ? short(mint, 6) : `$${sym(null)}`;
  const image = g?.image ?? t?.image;
  const logo = image ? `https://wsrv.nl/?url=${encodeURIComponent(ipfsGateway(image))}&w=240&h=240&fit=cover&output=png` : null;
  const verdict = g?.verdict;
  const color = verdict === "PUMPED" ? "#04784a" : verdict === "DUMPED" ? "#c8133c" : "#555c80";
  const line1 = g
    ? g.ttg_s != null ? `Graduated in ${dur(g.ttg_s)}` : "Graduated"
    : t
      ? `Race to graduation: ${(t.progress ?? 0).toFixed(0)}%`
      : "Not on our track";
  const line2 = g
    ? verdict ? `${verdict} ${ret(g.ret_1h)} in 1h` : g.note ? "No price data" : "Verdict pending"
    : t
      ? t.status === "dead" ? "Stalled" : "Still racing"
      : "pump.fun race on POD";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f3f5fb", color: "#0f1330", borderTop: "28px solid #2637d4", padding: 64, fontFamily: "Rubik" }}>
        <OgBrand size={64} />
        <div style={{ display: "flex", alignItems: "center", gap: 48, marginTop: 60 }}>
          <div style={{ width: 240, height: 240, borderRadius: 240, border: "16px solid #0f1330", display: "flex", overflow: "hidden", background: "#e7ebf6" }}>
            {logo ? <img src={logo} width={208} height={208} style={{ objectFit: "cover" }} alt="" /> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 88, fontWeight: 800 }}>{heading}</div>
            <div style={{ fontSize: 44, color: "#0f1330" }}>{line1}</div>
            <div style={{ fontFamily: "Bungee", fontSize: 50, color }}>{line2}</div>
          </div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 24, color: "#555c80", display: "flex" }}>Data by Coingecko API · race data from Solana</div>
      </div>
    ),
    { ...size, fonts: ogFonts() },
  );
}
