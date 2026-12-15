"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import bs58 from "bs58";
import { setMe, useMe } from "@/lib/auth-client";

export default function WalletBits() {
  const me = useMe();
  const { wallets, wallet, select, connect, connected, publicKey, signMessage, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pending = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  // close the wallet menu on Escape or outside click
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const c = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", k);
    window.addEventListener("mousedown", c);
    return () => {
      window.removeEventListener("keydown", k);
      window.removeEventListener("mousedown", c);
    };
  }, [open]);

  // after select(): connect, then sign once connected
  useEffect(() => {
    if (pending.current && wallet && !connected) connect().catch((e) => { pending.current = false; setBusy(false); setErr(e?.message || "connect failed"); });
  }, [wallet, connected, connect]);
  useEffect(() => {
    if (!pending.current || !connected || !publicKey || !signMessage) return;
    pending.current = false;
    (async () => {
      try {
        const w = publicKey.toBase58();
        const { message } = await fetch(`/api/auth/nonce?wallet=${w}`).then((r) => r.json());
        const sig = await signMessage(new TextEncoder().encode(message));
        const r = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wallet: w, message, signature: bs58.encode(sig) }),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "verify failed");
        setMe(d.wallet);
        setOpen(false);
      } catch (e) {
        setErr((e as Error).message || "sign failed");
      } finally {
        setBusy(false);
      }
    })();
  }, [connected, publicKey, signMessage]);

  if (me === undefined) return <span className="inline-block h-11 w-24" aria-hidden />;
  if (me)
    return (
      <span className="flex items-center gap-1">
        <Link href={`/calls/${me}`} className="chip num inline-flex min-h-11 items-center px-3 text-xs font-medium hover:border-ink" title="My practice calls">
          {me.slice(0, 4)}…{me.slice(-4)}
        </Link>
        <button
          className="inline-flex h-11 w-9 items-center justify-center rounded-full text-sm text-mute hover:bg-paper2 hover:text-ink"
          title="Sign out"
          aria-label="Sign out"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            setMe(null);
            disconnect().catch(() => {});
          }}
        >
          ⏏
        </button>
      </span>
    );

  const detected = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
  return (
    <div className="relative" ref={box}>
      <button onClick={() => { setOpen(!open); setErr(""); }} aria-expanded={open} aria-haspopup="menu" className="btn btn-flag !min-h-10 whitespace-nowrap rounded-full border-2 border-ink px-4 py-1.5 text-sm !shadow-[0_3px_0_var(--ink)] hover:!shadow-[0_4px_0_var(--ink)]" disabled={busy}>
        {busy ? "Signing…" : "Sign in"}
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 top-12 z-50 w-[min(16rem,calc(100vw-1.5rem))] p-2 text-sm shadow-2xl">
          {detected.length === 0 ? (
            <p className="p-2 text-ink2">
              No Solana wallet found.{" "}
              <a className="underline" href="https://phantom.com/download" target="_blank" rel="noreferrer">Get Phantom</a>
            </p>
          ) : (
            detected.map((w) => (
              <button
                key={w.adapter.name}
                role="menuitem" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left font-semibold hover:bg-paper2"
                onClick={() => {
                  setErr("");
                  setBusy(true);
                  pending.current = true;
                  if (wallet?.adapter.name === w.adapter.name) {
                    if (connected) { pending.current = true; setBusy(true); /* trigger sign effect */ disconnect().then(() => connect()); }
                    else connect().catch((e) => { pending.current = false; setBusy(false); setErr(e?.message || "connect failed"); });
                  } else select(w.adapter.name as WalletName);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.adapter.icon} alt="" className="h-5 w-5" /> {w.adapter.name}
              </button>
            ))
          )}
          <p className="px-2 pt-1 text-xs text-mute">Free: you only sign a message to prove the wallet is yours. No transaction, no fees.</p>
          {err && <p className="px-2 pt-1 text-xs text-dumpink">{err}</p>}
        </div>
      )}
    </div>
  );
}
