import { NextResponse } from "next/server";
import { limited } from "@/lib/ratelimit";
import { PublicKey, Transaction } from "@solana/web3.js";
import { ixMakeCall, callPda, toE12, ATTEST_AUTHORITY } from "@pod/shared/pod-program";
import { CALL_KIND, CALL_GRAD_WINDOW_S } from "@pod/shared/rules";
import { currentWallet } from "@/lib/session";
import { sel } from "@/lib/db";
import { cgCached } from "@/lib/cg";
import { isMint } from "@/lib/format";
import { attester, devnet } from "@/lib/attest";

export const dynamic = "force-dynamic";

/**
 * Builds a make_call transaction for the signed-in wallet. The server attests the entry price (CoinGecko onchain
 * token price, else curve price x CoinGecko SOL/USD) and the curve progress (Helius), co-signs as attest authority,
 * and returns the partially-signed tx. The user's wallet signs it and pays the devnet fee + rent.
 */
export async function POST(req: Request) {
  const rl = limited(req, "prepare", 8);
  if (rl) return rl;
  const wallet = await currentWallet();
  if (!wallet) return NextResponse.json({ error: "sign in first" }, { status: 401 });
  const { mint, kind } = (await req.json().catch(() => ({}))) as { mint?: string; kind?: number };
  if (typeof mint !== "string" || !isMint(mint) || ![0, 1, 2].includes(Number(kind))) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const k = Number(kind);
  const [[tok], [grad]] = await Promise.all([
    sel<{ status: string; progress: number | null; price_sol: number | null; symbol: string | null }>(`pod_tokens?mint=eq.${mint}&select=status,progress,price_sol,symbol`),
    sel<{ mint: string }>(`pod_graduations?mint=eq.${mint}&select=mint`),
  ]);
  if (!tok || tok.status !== "curve" || grad) return NextResponse.json({ error: "only tokens still on the curve can be called" }, { status: 400 });
  const kp = attester();
  if (!kp || !kp.publicKey.equals(ATTEST_AUTHORITY)) return NextResponse.json({ error: "attester not configured" }, { status: 503 });

  // entry price
  const p = await cgCached<{ data?: { attributes?: { token_prices?: Record<string, string> } } }>(
    `/onchain/simple/networks/solana/token_price/${mint}`, "token_price:call", 15);
  let price = Number(p.data?.data?.attributes?.token_prices?.[mint] ?? NaN);
  let source = "coingecko:onchain_token_price";
  if (!isFinite(price) || price <= 0) {
    const sol = await cgCached<{ solana?: { usd?: number } }>("/simple/price?ids=solana&vs_currencies=usd", "simple_price:call", 120);
    const su = sol.data?.solana?.usd;
    if (su && tok.price_sol) {
      price = tok.price_sol * su;
      source = "helius:curve_price x coingecko:sol_usd";
    } else return NextResponse.json({ error: "no price data yet" }, { status: 503 });
  }
  const caller = new PublicKey(wallet);
  const mintPk = new PublicKey(mint);
  const conn = devnet();
  const pda = callPda(caller, mintPk, k);
  if (await conn.getAccountInfo(pda)) return NextResponse.json({ error: "you already made this call" }, { status: 409 });
  const progressBps = Math.min(9999, Math.round((tok.progress ?? 0) * 100));
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: caller, blockhash, lastValidBlockHeight }).add(
    ixMakeCall({
      caller, authority: kp.publicKey, mint: mintPk, kind: k,
      horizonS: k === CALL_KIND.GRAD_30M ? 1800 : CALL_GRAD_WINDOW_S,
      entryPriceE12: toE12(price), progressBps, attestedAt: Math.floor(Date.now() / 1000),
    }),
  );
  tx.partialSign(kp);
  return NextResponse.json({
    tx: tx.serialize({ requireAllSignatures: false }).toString("base64"),
    pda: pda.toBase58(), price, priceSource: source, progressBps, symbol: tok.symbol,
  });
}
