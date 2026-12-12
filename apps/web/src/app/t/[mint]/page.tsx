import Link from "next/link";
import { sel } from "@/lib/db";
import { isMint, short, dur, ret, sym as symbol } from "@/lib/format";
import { studySummary } from "@/lib/study";
import type { GradRow, TokenRow } from "@/lib/types";
import TokenLive from "@/components/TokenLive";
import { TokenLogo } from "@/components/CoinBuddy";
import Stamp from "@/components/Stamp";
import CgBadge from "@/components/CgBadge";
import CallPanel from "@/components/CallPanel";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/t/[mint]">) {
  const { mint } = await params;
  const [t] = isMint(mint) ? await sel<{ symbol: string | null }>(`pod_graduations?mint=eq.${mint}&select=symbol`, 60).catch(() => []) : [];
  return { title: `${t?.symbol ? "$" + t.symbol : short(mint)} — POD` };
}

export default async function TokenPage({ params }: PageProps<"/t/[mint]">) {
  const { mint } = await params;
  if (!isMint(mint)) notFound();
  const [[token], [grad], study] = await Promise.all([
    sel<TokenRow>(`pod_tokens?mint=eq.${mint}&select=*`),
    sel<GradRow>(`pod_graduations?mint=eq.${mint}&select=*`),
    studySummary().catch(() => null),
  ]);
  const sym = token?.symbol ?? grad?.symbol;
  const name = token?.name ?? grad?.name;
  const image = token?.image ?? grad?.image ?? null;
  if (!token && !grad)
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <div className="display text-3xl">Not on the radar</div>
        <p className="mt-2 text-sm text-mute">POD stores pump.fun tokens once their curve passes 3%, plus every graduation it sees.</p>
        <Link href="/" className="mt-4 inline-block rounded-full bg-lime px-4 py-2 font-bold text-bg">Back to the race</Link>
      </div>
    );
  const cohort = study?.survival ?? [];
  const graduated = !!grad || token?.status === "graduated";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <TokenLogo image={image} mint={mint} symbol={sym} size={64} />
        <div className="min-w-0">
          <h1 className="display text-4xl leading-none sm:text-5xl">${symbol(sym)}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-mute">
            <span>{name}</span>
            <a className="num hover:text-lime" href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer">{short(mint, 6)}</a>
            {token?.mayhem && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-warn">Mayhem mode</span>}
            <span className={`rounded-full px-2 py-0.5 ${graduated ? "bg-gold/15 text-gold" : "bg-lime/15 text-lime"}`}>{graduated ? "graduated" : token?.status === "dead" ? "stalled" : "on the curve"}</span>
          </div>
        </div>
        {grad && (
          <div className="ml-auto text-right">
            <Stamp v={grad.verdict} />
            <div className="mt-1 text-xs text-mute">{grad.verdict ? <>1h after graduation: <b className="num text-fg">{ret(grad.ret_1h)}</b></> : "verdict 1h after graduation"}</div>
          </div>
        )}
      </div>

      {grad && (
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="display text-2xl">
              Graduated{grad.ttg_s != null && <> in <span className="text-gold">{dur(grad.ttg_s)}</span></>}
            </h2>
            <span className="text-xs text-mute">
              {grad.lag_ms != null ? (grad.lag_ms >= 0 ? `⚡ Helius saw it ${(grad.lag_ms / 1000).toFixed(1)}s before CoinGecko` : `CoinGecko ${(-grad.lag_ms / 1000).toFixed(1)}s before Helius`) : grad.source === "backfill" ? "backfilled from CoinGecko" : ""}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["ret_5m", "ret_1h", "ret_6h", "ret_24h"] as const).map((k, i) => {
              const v = grad[k];
              const c = cohort[i];
              return (
                <div key={k} className="rounded-2xl bg-bg/50 p-3">
                  <div className="text-[11px] text-mute">{["+5 min", "+1 hour", "+6 hours", "+24 hours"][i]}</div>
                  <div className={`num text-2xl font-bold ${v == null ? "text-mute" : v > 0 ? "text-lime" : "text-pink"}`}>{v == null ? "pending" : ret(v)}</div>
                  <div className="text-[11px] text-mute">cohort median <span className="num">{ret(c?.median)}</span></div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-mute">
            <span>peak 1h <b className="num text-fg">{ret(grad.peak_1h)}</b></span>
            <span>max drawdown 24h <b className="num text-fg">{ret(grad.mdd_24h)}</b></span>
            {grad.note && <span>{grad.note}</span>}
            <CgBadge />
          </div>
        </div>
      )}

      <TokenLive mint={mint} token={token ?? null} grad={grad ?? null} />
      {!graduated && <CallPanel mint={mint} symbol={sym ?? null} />}
    </div>
  );
}
