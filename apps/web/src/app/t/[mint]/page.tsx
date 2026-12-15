import Link from "next/link";
import { notFound } from "next/navigation";
import { GRAD_PAGE_COLS, TOKEN_COLS } from "@/lib/cols";
import { sel } from "@/lib/db";
import { isMint, short, dur, ret, sym as symbol } from "@/lib/format";
import { studySummary } from "@/lib/study";
import type { GradRow, TokenRow } from "@/lib/types";
import TokenLive from "@/components/TokenLive";
import { TokenLogo } from "@/components/CoinBuddy";
import Stamp from "@/components/Stamp";
import CgBadge from "@/components/CgBadge";
import CallPanel from "@/components/CallPanel";
import PasteBox from "@/components/PasteBox";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/t/[mint]">) {
  const { mint } = await params;
  if (!isMint(mint)) return { title: "Coin not found", robots: { index: false } };
  const [t] = await sel<{ symbol: string | null; verdict: string | null; note: string | null }>(`pod_graduations?mint=eq.${mint}&select=symbol,verdict,note`, 60).catch(() => []);
  const [k] = t ? [] : await sel<{ symbol: string | null }>(`pod_tokens?mint=eq.${mint}&select=symbol`, 60).catch(() => []);
  const s = t?.symbol ?? k?.symbol;
  const name = s ? `$${symbol(s)}` : short(mint);
  return {
    title: t?.verdict
      ? `${name} — ${t.verdict} 1h after graduating`
      : t
        ? `${name} — graduated, ${t.note ? "no price data" : "result pending"}`
        : k
          ? `${name} — live race to graduation`
          : `${name} — not on our track`,
    description: `${name} on POD: live race to graduation, safety check in plain words, price chart and what happened after graduating. Data by CoinGecko API.`,
    alternates: { canonical: `/t/${mint}` },
  };
}

const HORIZONS = [
  ["ret_5m", "5 minutes later"],
  ["ret_1h", "1 hour later"],
  ["ret_6h", "6 hours later"],
  ["ret_24h", "1 day later"],
] as const;

export default async function TokenPage({ params }: PageProps<"/t/[mint]">) {
  const { mint } = await params;
  if (!isMint(mint)) notFound();
  const [[token], [grad], study] = await Promise.all([
    sel<TokenRow>(`pod_tokens?mint=eq.${mint}&select=${TOKEN_COLS}`).catch(() => [] as TokenRow[]),
    sel<GradRow>(`pod_graduations?mint=eq.${mint}&select=${GRAD_PAGE_COLS}`).catch(() => [] as GradRow[]),
    studySummary().catch(() => null),
  ]);
  const sym = token?.symbol ?? grad?.symbol;
  const name = token?.name ?? grad?.name;
  const image = token?.image ?? grad?.image ?? null;
  if (!token && !grad)
    return (
      <div className="mx-auto max-w-xl space-y-5 py-6 text-center">
        <div className="checker mx-auto h-12 w-12 rounded-lg ring-[3px] ring-ink" aria-hidden />
        <h1 className="display text-3xl">Not on our track</h1>
        <p className="text-ink2">
          POD follows new <b>pump.fun</b> coins as they start filling up, plus the pump.fun graduations it sees. This address
          (<span className="num">{short(mint, 6)}</span>) isn&apos;t one of them — it may be too new, stalled long ago, from before POD started watching, from another launchpad, or not a coin address.
        </p>
        <div className="mx-auto max-w-lg text-left">
          <PasteBox size="sm" />
        </div>
        <Link href="/#race" className="btn btn-ink">Back to the live race</Link>
      </div>
    );
  const cohort = study?.survival ?? [];
  // stage 4 without a verdict: the hour passed but CoinGecko had no candles to judge it
  const noData = !!grad && !grad.verdict && !!grad.note;
  const graduated = !!grad || token?.status === "graduated";
  const status = graduated ? "Graduated 🎓" : token?.status === "dead" ? "Stalled" : "Still racing";
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-4">
        <TokenLogo image={image} mint={mint} symbol={sym} size={68} />
        <div className="min-w-0 flex-1">
          <h1 className="display truncate text-3xl leading-none sm:text-5xl">${symbol(sym)}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink2">
            {name && <span className="max-w-[16rem] truncate">{name}</span>}
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${graduated ? "bg-flag text-ink" : token?.status === "dead" ? "bg-paper2 text-ink2" : "bg-track text-white"}`}>{status}</span>
            {token?.mayhem && <span className="rounded-full bg-flag/30 px-2.5 py-0.5 text-xs font-bold text-flagink">Mayhem mode</span>}
            <a className="tap num text-xs text-track underline underline-offset-2" href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer" title="View on Solscan">
              {short(mint, 5)}
            </a>
          </div>
        </div>
        {grad && (
          <div className="text-right">
            <Stamp v={grad.verdict} noData={noData} />
            <div className="mt-2 text-xs text-ink2">
              {grad.verdict ? <>1 hour after graduating: <b className="num text-ink">{ret(grad.ret_1h)}</b></> : noData ? "No price data, so no verdict" : "Verdict 1 hour after graduating"}
            </div>
          </div>
        )}
      </header>

      {grad && (
        <section className="card p-4" aria-labelledby="after-h">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="after-h" className="display text-xl">
              After graduating{grad.ttg_s != null && <span className="font-sans text-sm font-normal text-ink2"> · it raced to 100% in <b className="num text-ink">{dur(grad.ttg_s)}</b></span>}
            </h2>
            <CgBadge />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {HORIZONS.map(([k, label], i) => {
              const v = grad[k];
              const c = cohort[i];
              return (
                <div key={k} className="rounded-2xl bg-paper p-3">
                  <div className="text-xs text-ink2">{label}</div>
                  <div className={`num text-2xl font-medium ${v == null ? "text-mute" : v > 0 ? "text-pumpink" : "text-dumpink"}`}>{v == null ? (noData ? "no data" : "pending") : ret(v)}</div>
                  <div className="text-[11px] text-mute">typical graduate <span className="num">{ret(c?.median)}</span></div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink2">
            <span>Best moment in the first hour <b className="num text-ink">{ret(grad.peak_1h)}</b></span>
            <span>Deepest drop in the first day <b className="num text-ink">{ret(grad.mdd_24h)}</b></span>
            {grad.note && <span>{grad.note}</span>}
          </div>
          <p className="mt-2 text-[11px] text-mute">Measured from the first price on its new market, using CoinGecko 1-minute candles. <Link href="/docs#rule" className="underline">The rule</Link></p>
        </section>
      )}

      <TokenLive mint={mint} token={token ?? null} grad={grad ?? null} />
      {!graduated && token?.status === "curve" && <CallPanel mint={mint} symbol={sym ?? null} />}
    </div>
  );
}
