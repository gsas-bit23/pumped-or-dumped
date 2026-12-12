"use client";
import { useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { Connection, Transaction } from "@solana/web3.js";
import { useMe } from "@/lib/auth-client";
import { price as fmtPrice } from "@/lib/format";

const DEVNET = process.env.NEXT_PUBLIC_DEVNET_RPC || "https://api.devnet.solana.com";
const KINDS = [
  { k: 0, label: "PUMPED", sub: "graduates in 24h & up 1h after", cls: "bg-lime text-bg" },
  { k: 1, label: "DUMPED", sub: "fails to graduate, or down 1h after", cls: "bg-pink text-white" },
  { k: 2, label: "GRADS ≤30M", sub: "graduates within 30 minutes", cls: "bg-gold text-bg" },
];

/** Make a graduation call on Solana devnet: server attests entry data, your wallet signs + pays devnet fees. */
export default function CallPanel({ mint, symbol }: { mint: string; symbol: string | null }) {
  const me = useMe();
  const { publicKey, signTransaction, connected } = useWallet();
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ sig: string; pda: string; label: string; price: number } | null>(null);

  async function call(k: number, label: string) {
    setErr("");
    if (!me) return setErr("Sign in with your wallet first (top right).");
    if (!connected || !publicKey || !signTransaction) return setErr("Wallet not connected - sign in again.");
    if (publicKey.toBase58() !== me) return setErr("Connected wallet differs from signed-in wallet.");
    setBusy(k);
    try {
      const r = await fetch("/api/calls/prepare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint, kind: k }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "prepare failed");
      const tx = Transaction.from(Uint8Array.from(atob(d.tx), (c) => c.charCodeAt(0)));
      const signed = await signTransaction(tx);
      const conn = new Connection(DEVNET, "confirmed");
      const sig = await conn.sendRawTransaction(signed.serialize());
      await conn.confirmTransaction({ signature: sig, blockhash: tx.recentBlockhash!, lastValidBlockHeight: tx.lastValidBlockHeight! }, "confirmed");
      await fetch("/api/calls/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pda: d.pda, sig }) });
      setDone({ sig, pda: d.pda, label, price: d.price });
    } catch (e) {
      const m = (e as Error).message || "failed";
      setErr(/insufficient|0x1\b|debit/i.test(m) ? "Your wallet needs devnet SOL (free at faucet.solana.com)." : m);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div id="call" className="card scroll-mt-24 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="display text-2xl">Call it 📣 <span className="text-mute">${symbol ?? ""}</span></h2>
        <span className="text-xs text-mute">recorded on Solana devnet · graded by CoinGecko data · <Link href="/docs#calls" className="underline">rules</Link></span>
      </div>
      {done ? (
        <div className="rounded-2xl bg-lime/10 p-4 text-sm">
          <div className="display text-xl text-lime">Called {done.label} ✓</div>
          <div className="mt-1 text-mute">entry {fmtPrice(done.price)} · graded automatically</div>
          <div className="mt-2 flex flex-wrap gap-3">
            <a className="underline" href={`https://explorer.solana.com/tx/${done.sig}?cluster=devnet`} target="_blank" rel="noreferrer">tx on Explorer</a>
            <a className="underline" href={`https://explorer.solana.com/address/${done.pda}?cluster=devnet`} target="_blank" rel="noreferrer">call account</a>
            {me && <Link className="underline" href={`/calls/${me}`}>my calls</Link>}
          </div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map((x) => (
            <button key={x.k} disabled={busy != null} onClick={() => call(x.k, x.label)} className={`rounded-2xl px-3 py-3 text-left transition hover:brightness-110 disabled:opacity-60 ${x.cls}`}>
              <div className="display text-2xl">{busy === x.k ? "Signing…" : x.label}</div>
              <div className="text-xs opacity-80">{x.sub}</div>
            </button>
          ))}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-pink">{err}</p>}
      {!me && !done && <p className="mt-2 text-xs text-mute">Sign in (no fees) → pick a side → approve one devnet transaction (needs free devnet SOL).</p>}
    </div>
  );
}
