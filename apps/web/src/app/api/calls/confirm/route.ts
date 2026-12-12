import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { decodeCall, isCallAccount, fromE12, POD_PROGRAM_ID } from "@pod/shared/pod-program";
import { currentWallet } from "@/lib/session";
import { ingest, sel } from "@/lib/db";
import { devnet } from "@/lib/attest";

export const dynamic = "force-dynamic";

/** After the user's tx lands: read the Call PDA from devnet (source of truth) and mirror it into pod_calls. */
export async function POST(req: Request) {
  const wallet = await currentWallet();
  const { pda, sig } = (await req.json().catch(() => ({}))) as { pda?: string; sig?: string };
  if (!wallet || !pda || !sig) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const acc = await devnet().getAccountInfo(new PublicKey(pda), "confirmed");
  if (!acc || !acc.owner.equals(POD_PROGRAM_ID) || !isCallAccount(acc.data)) return NextResponse.json({ error: "call not found on devnet" }, { status: 404 });
  const c = decodeCall(acc.data);
  if (c.caller !== wallet) return NextResponse.json({ error: "not your call" }, { status: 403 });
  const [t] = await sel<{ symbol: string | null }>(`pod_tokens?mint=eq.${c.mint}&select=symbol`);
  await ingest(
    "pod_calls",
    [{
      pda, caller: c.caller, mint: c.mint, kind: c.kind, horizon_s: c.horizonS, created_at: new Date(c.createdAt * 1000).toISOString(),
      created_slot: c.createdSlot, entry_price: fromE12(c.entryPriceE12), progress_bps: c.progressBps, status: c.status,
      tx_sig: sig, symbol: t?.symbol ?? null, updated_at: new Date().toISOString(),
    }],
    "pda",
  );
  return NextResponse.json({ ok: true });
}
