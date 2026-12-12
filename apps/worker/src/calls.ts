// Graduation calls: mirror the devnet program accounts into pod_calls and grade open calls with the POD rule
// (CoinGecko post-graduation OHLCV via the survival study rows), writing results on-chain with resolve_call.
import { PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { POD_PROGRAM_ID, CALL_ACCOUNT_SIZE, decodeCall, isCallAccount, ixResolveCall, fromE12, toE12, callPda, type CallAccount } from "@pod/shared/pod-program";
import { gradeCall, CALL_KIND, CALL_STATUS } from "@pod/shared/rules";
import { parsePumpCurve } from "@pod/shared/curve";
import { select, ingestSafe } from "./db.ts";
import { devnet, loadAttester } from "./devnet.ts";
import { getMultipleAccounts } from "./helius.ts";
import { pumpCurvePda } from "./enrich.ts";
import { log, sleep } from "./env.ts";

export const callStats = { synced: 0, open: 0, resolved: 0, lastSyncAt: null as string | null, lastError: null as string | null };

interface GradInfo {
  mint: string;
  graduated_at: string;
  ret_1h: number | null;
  p0: number | null;
  symbol: string | null;
}

async function symbols(mints: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!mints.length) return out;
  const list = mints.join(",");
  const [a, b] = await Promise.all([
    select<{ mint: string; symbol: string | null }>(`pod_tokens?mint=in.(${list})&select=mint,symbol`).catch(() => []),
    select<{ mint: string; symbol: string | null }>(`pod_graduations?mint=in.(${list})&select=mint,symbol`).catch(() => []),
  ]);
  for (const r of [...a, ...b]) if (r.symbol) out.set(r.mint, r.symbol);
  return out;
}

function row(pda: string, c: CallAccount, symbol: string | null) {
  return {
    pda, caller: c.caller, mint: c.mint, kind: c.kind, horizon_s: c.horizonS,
    created_at: new Date(c.createdAt * 1000).toISOString(), created_slot: c.createdSlot,
    entry_price: fromE12(c.entryPriceE12), progress_bps: c.progressBps, status: c.status,
    resolved_at: c.resolvedAt ? new Date(c.resolvedAt * 1000).toISOString() : null,
    exit_price: c.exitPriceE12 ? fromE12(c.exitPriceE12) : null, ret_bps: c.status ? c.retBps : null,
    symbol, updated_at: new Date().toISOString(),
  };
}

export async function syncAndGrade() {
  const conn = devnet();
  const accs = await conn.getProgramAccounts(POD_PROGRAM_ID, { filters: [{ dataSize: CALL_ACCOUNT_SIZE }] });
  const calls = accs.filter((a) => isCallAccount(a.account.data)).map((a) => ({ pda: a.pubkey.toBase58(), c: decodeCall(a.account.data) }));
  const syms = await symbols([...new Set(calls.map((x) => x.c.mint))]);
  await ingestSafe("pod_calls", calls.map((x) => row(x.pda, x.c, syms.get(x.c.mint) ?? null)), "pda");
  callStats.synced = calls.length;
  callStats.open = calls.filter((x) => x.c.status === 0).length;
  callStats.lastSyncAt = new Date().toISOString();

  const open = calls.filter((x) => x.c.status === CALL_STATUS.OPEN);
  if (!open.length) return;
  const attester = loadAttester();
  if (!attester) return;
  const mints = [...new Set(open.map((x) => x.c.mint))];
  const grads = new Map((await select<GradInfo>(`pod_graduations?mint=in.(${mints.join(",")})&select=mint,graduated_at,ret_1h,p0,symbol`)).map((g) => [g.mint, g]));
  // tokens we never saw graduate: confirm on-chain whether the curve completed
  const unknown = mints.filter((m) => !grads.has(m));
  const curveDone = new Map<string, boolean>();
  if (unknown.length) {
    const accsC = await getMultipleAccounts(unknown.map((m) => pumpCurvePda(m)));
    unknown.forEach((m, i) => {
      const a = accsC[i];
      curveDone.set(m, a ? !!parsePumpCurve(a.data)?.complete : false);
    });
  }
  const now = Math.floor(Date.now() / 1000);
  for (const { pda, c } of open) {
    const g = grads.get(c.mint);
    let decision = gradeCall({
      kind: c.kind, createdAt: c.createdAt, horizonS: c.horizonS, now,
      graduatedAt: g ? Math.floor(Date.parse(g.graduated_at) / 1000) : null,
      ret1h: g?.ret_1h ?? null,
    });
    if (!g && curveDone.get(c.mint)) decision = { status: CALL_STATUS.VOID, reason: "graduated but not observed by POD" };
    if (!decision) continue;
    const exit = g?.p0 != null && g.ret_1h != null ? g.p0 * (1 + g.ret_1h) : 0;
    const retBps = c.kind === CALL_KIND.GRAD_30M || g?.ret_1h == null ? 0 : Math.round(g.ret_1h * 10_000);
    try {
      const tx = new Transaction().add(
        ixResolveCall({ authority: attester.publicKey, call: new PublicKey(pda), status: decision.status, exitPriceE12: toE12(exit), retBps }),
      );
      const sig = await sendAndConfirmTransaction(conn, tx, [attester], { commitment: "confirmed" });
      callStats.resolved++;
      log("call resolved", pda, decision, sig);
      const resolvedRow = {
        ...row(
          pda,
          { ...c, status: decision.status, resolvedAt: Math.floor(Date.now() / 1000), exitPriceE12: toE12(exit), retBps },
          syms.get(c.mint) ?? null,
        ),
        resolve_sig: sig,
      };
      await ingestSafe("pod_calls", [resolvedRow], "pda");
    } catch (e) {
      callStats.lastError = (e as Error).message.slice(0, 200);
      log("resolve failed", pda, callStats.lastError);
    }
  }
}

export function startCalls(stop: () => boolean) {
  void (async () => {
    while (!stop()) {
      try {
        await syncAndGrade();
      } catch (e) {
        callStats.lastError = (e as Error).message.slice(0, 200);
        log("calls loop failed", callStats.lastError);
      }
      await sleep(60_000);
    }
  })();
}
export { callPda };
