"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import bs58 from "bs58";
import { setMe, useMe } from "@/lib/auth-client";

export default function WalletBits() {
  const wallets = useMemo(() => [], []); // Wallet Standard wallets (Phantom, Solflare, Backpack…) are auto-detected
  return (
    <WalletProvider wallets={wallets} autoConnect={false}>
      <Inner />
    </WalletProvider>
  );
}

function Inner() {
  const me = useMe();
  const { wallets, wallet, select, connect, connected, publicKey, signMessage, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pending = useRef(false);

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

  if (me === undefined) return <span className="w-20" />;
  if (me)
    return (
      <span className="flex items-center gap-1">
        <Link href={`/calls/${me}`} className="chip num px-2.5 py-1 text-xs hover:border-lime">
          {me.slice(0, 4)}…{me.slice(-4)}
        </Link>
        <button
          className="px-1 text-xs text-mute hover:text-fg"
          title="Sign out"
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
    <div className="relative">
      <button onClick={() => { setOpen(!open); setErr(""); }} className="rounded-full bg-lime px-3.5 py-1.5 text-sm font-extrabold text-bg hover:brightness-110" disabled={busy}>
        {busy ? "Signing…" : "Sign in"}
      </button>
      {open && (
        <div className="card absolute right-0 top-10 z-50 w-60 p-2 text-sm shadow-2xl">
          {detected.length === 0 ? (
            <p className="p-2 text-mute">
              No Solana wallet found.{" "}
              <a className="underline" href="https://phantom.com/download" target="_blank" rel="noreferrer">Get Phantom</a>
            </p>
          ) : (
            detected.map((w) => (
              <button
                key={w.adapter.name}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-panel2"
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
          <p className="px-2 pt-1 text-[11px] text-mute">Signs a message. No transaction.</p>
          {err && <p className="px-2 pt-1 text-xs text-pink">{err}</p>}
        </div>
      )}
    </div>
  );
}
