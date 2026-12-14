"use client";
import { useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { Connection, Transaction } from "@solana/web3.js";
import { useMe } from "@/lib/auth-client";
import { price as fmtPrice } from "@/lib/format";

const DEVNET = process.env.NEXT_PUBLIC_DEVNET_RPC || "https://api.devnet.solana.com";
const KINDS = [
  { k: 0, label: "PUMPED", sub: "Graduates within 24h and is higher 1h later", cls: "bg-pump text-ink" },
  { k: 1, label: "DUMPED", sub: "Never graduates, or is lower 1h after graduating", cls: "bg-dump text-white" },
  { k: 2, label: "FAST FINISH", sub: "Graduates within the next 30 minutes", cls: "bg-flag text-ink" },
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
    if (!me) return setErr("Sign in with your wallet first (button at the top right).");
    if (!connected || !publicKey || !signTransaction) return setErr("Your wallet isn't connected right now — sign in again.");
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
      setErr(/insufficient|0x1\b|debit|no record of a prior credit/i.test(m) ? "Your wallet needs a little devnet SOL for the test fee — it's free at faucet.solana.com." : m);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="call" className="card scroll-mt-28 overflow-hidden p-0" aria-labelledby="call-h">
      <div className="checker-band h-2" aria-hidden />
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="call-h" className="display text-2xl">Call it 📣 <span className="text-mute">${symbol ?? ""}</span></h2>
          <span className="rounded-full bg-flag px-2.5 py-0.5 text-xs font-bold text-ink">Free practice · Solana devnet · no real money</span>
        </div>
        <p className="mt-2 text-sm text-ink2">
          Make a prediction and POD grades it automatically with CoinGecko prices. Your call is saved on Solana devnet (a free test network), so
          everyone can check it. <Link href="/docs#calls" className="font-semibold text-track underline underline-offset-2">Rules</Link>
        </p>
        {done ? (
          <div className="mt-4 rounded-2xl border-[2px] border-pump bg-pump/10 p-4 text-sm" role="status">
            <div className="display text-xl text-pumpink">Called {done.label} ✓</div>
            <div className="mt-1 text-ink2">Price when you called: <b className="num text-ink">{fmtPrice(done.price)}</b> · graded automatically</div>
            <div className="mt-2 flex flex-wrap gap-4">
              <a className="font-semibold text-track underline" href={`https://explorer.solana.com/tx/${done.sig}?cluster=devnet`} target="_blank" rel="noreferrer">Your transaction</a>
              <a className="font-semibold text-track underline" href={`https://explorer.solana.com/address/${done.pda}?cluster=devnet`} target="_blank" rel="noreferrer">Saved call</a>
              {me && <Link className="font-semibold text-track underline" href={`/calls/${me}`}>My calls</Link>}
            </div>
          </div>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {KINDS.map((x) => (
              <button
                key={x.k}
                disabled={busy != null}
                onClick={() => call(x.k, x.label)}
                className={`min-h-[72px] rounded-2xl border-[2px] border-ink px-3 py-3 text-left shadow-[0_4px_0_var(--ink)] transition-transform hover:-translate-y-0.5 disabled:opacity-60 ${x.cls}`}
              >
                <div className="display text-xl">{busy === x.k ? "Check your wallet…" : x.label}</div>
                <div className="text-xs font-medium opacity-90">{x.sub}</div>
              </button>
            ))}
          </div>
        )}
        {err && <p className="mt-3 text-sm font-medium text-dumpink" role="alert">{err}</p>}
        {!me && !done && (
          <ol className="mt-4 grid gap-1 text-xs text-ink2 sm:grid-cols-3">
            <li><b className="text-ink">1.</b> Sign in (top right) — free, just a signature.</li>
            <li><b className="text-ink">2.</b> Get free devnet SOL at <a className="underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a> for the tiny test fee.</li>
            <li><b className="text-ink">3.</b> Pick a side and approve one devnet transaction.</li>
          </ol>
        )}
      </div>
    </section>
  );
}
