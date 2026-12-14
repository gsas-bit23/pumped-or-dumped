"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const B58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;
/** Pull a Solana mint out of whatever was pasted: a bare address or a pump.fun / Solscan / DEX link. */
export function extractMint(input: string): string | null {
  const hits = input.trim().match(B58);
  if (!hits) return null;
  return hits.find((h) => h.endsWith("pump")) ?? hits[hits.length - 1];
}

export default function PasteBox({ example, size = "lg" }: { example?: { mint: string; symbol: string | null } | null; size?: "lg" | "sm" }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = extractMint(v);
    if (!m) return setErr("That doesn't look like a Solana coin address. Paste the address (or a pump.fun link) of the coin.");
    setErr("");
    router.push(`/t/${m}`);
  };
  return (
    <form onSubmit={go} className="w-full" role="search" aria-label="Look up a coin">
      <label htmlFor="paste" className="sr-only">Coin address or pump.fun link</label>
      <div className={`flex w-full items-stretch gap-2 rounded-2xl border-[2px] border-ink bg-card p-1.5 shadow-[0_4px_0_var(--ink)] ${size === "lg" ? "" : "max-w-xl"}`}>
        <input
          id="paste"
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="Paste coin address or link"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!err}
          aria-describedby={err ? "paste-err" : undefined}
          className="num min-w-0 flex-1 bg-transparent px-2.5 text-[15px] text-ink outline-none placeholder:font-sans placeholder:text-mute"
        />
        <button type="submit" className="btn btn-flag shrink-0 px-4">Check it</button>
      </div>
      {err ? (
        <p id="paste-err" className="mt-2 text-sm font-medium text-dumpink">{err}</p>
      ) : example ? (
        <p className="mt-2 text-sm text-mute">
          No address handy? Try{" "}
          <Link href={`/t/${example.mint}`} className="font-semibold text-track underline underline-offset-2">${example.symbol ?? "a coin on the track"}</Link>, racing right now.
        </p>
      ) : null}
    </form>
  );
}
