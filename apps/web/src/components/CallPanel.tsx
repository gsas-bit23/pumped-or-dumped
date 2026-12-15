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
  { k: 1, label: "DUMPED", sub: "Doesn't graduate within 24h, or isn't higher 1h after", cls: "bg-dumpink text-white" },
  { k: 2, label: "FAST FINISH", sub: "Graduates within the next 30 minutes", cls: "bg-flag text-ink" },
];

/**
 * Wait for a devnet transaction by polling its status (public devnet RPC websockets are flaky), re-sending it every
 * few seconds while its blockhash is valid. A final status lookup avoids false "expired" errors for txs that landed.
 */
async function landed(conn: Connection, sig: string, raw: Uint8Array | Buffer, lastValid: number) {
  for (let i = 0; i < 40; i++) {
    const st = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: i % 5 === 4 }).catch(() => null))?.value?.[0];
    if (st?.err) throw new Error("The devnet transaction failed. Please try again.");
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return;
    const h = await conn.getBlockHeight("confirmed").catch(() => 0);
    if (h > lastValid + 5) break;
    if (i % 2 === 1) conn.sendRawTransaction(raw, { skipPreflight: true }).catch(() => {});
    await new Promise((r) => setTimeout(r, 1500));
  }
  const st = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: true }).catch(() => null))?.value?.[0];
  if (st && !st.err && st.confirmationStatus) return;
  throw new Error("Devnet didn't confirm the transaction in time — please try again.");
}

/** Make a graduation call on Solana devnet: server attests entry data, your wallet signs + pays devnet fees. */
export default function CallPanel({ mint, symbol }: { mint: string; symbol: string | null }) {
  const me = useMe();
  const { wallet } = useWallet();
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ sig: string; pda: string; label: string; price: number } | null>(null);

  async function call(k: number, label: string) {
    setErr("");
    if (!me) return setErr("Sign in with your wallet first (button at the top right).");
    const ad = wallet?.adapter;
    if (!ad) return setErr("Your wallet isn't connected right now — tap Sign in again.");
    setBusy(k);
    try {
      // after a reload the session cookie survives but the wallet connection doesn't: reconnect the chosen wallet
      if (!ad.connected) await ad.connect();
      if (!ad.publicKey || !("signTransaction" in ad)) throw new Error("This wallet can't sign transactions.");
      if (ad.publicKey.toBase58() !== me) throw new Error("The connected wallet is not the one you signed in with. Sign out and sign in again.");
      const signTransaction = (ad as unknown as { signTransaction: (t: Transaction) => Promise<Transaction> }).signTransaction.bind(ad);
      const r = await fetch("/api/calls/prepare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint, kind: k }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "prepare failed");
      const tx = Transaction.from(Uint8Array.from(atob(d.tx), (c) => c.charCodeAt(0)));
      const signed = await signTransaction(tx);
      const conn = new Connection(DEVNET, "confirmed");
      const raw = signed.serialize();
      const sig = await conn.sendRawTransaction(raw);
      await landed(conn, sig, raw, tx.lastValidBlockHeight!);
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
          Make a prediction and POD grades it automatically (real CoinGecko prices for PUMPED and DUMPED, graduation time for FAST FINISH). Your call is saved on Solana devnet (a free test network), so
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
