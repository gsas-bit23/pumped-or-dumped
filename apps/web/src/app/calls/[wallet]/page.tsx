import { notFound } from "next/navigation";
import { callsBy, leaderboard } from "@/lib/calls";
import CallList from "@/components/CallList";
import { isMint, short } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function WalletCalls({ params }: PageProps<"/calls/[wallet]">) {
  const { wallet } = await params;
  if (!isMint(wallet)) notFound();
  const rows = await callsBy(wallet).catch(() => []);
  const [s] = leaderboard(rows);
  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs font-bold tracking-widest text-lime">CALLER</div>
        <h1 className="display num text-3xl sm:text-4xl">{short(wallet, 6)}</h1>
        <a className="text-xs text-mute underline" href={`https://explorer.solana.com/address/${wallet}?cluster=devnet`} target="_blank" rel="noreferrer">devnet explorer</a>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Calls", s?.calls ?? 0], ["Accuracy", s?.accuracy != null ? `${(s.accuracy * 100).toFixed(0)}%` : "–"], ["Won", s?.won ?? 0], ["Lost", s?.lost ?? 0]].map(([l, v]) => (
          <div key={String(l)} className="card p-4"><div className="text-xs text-mute">{l}</div><div className="num text-3xl font-bold">{v}</div></div>
        ))}
      </div>
      <div className="card p-4"><CallList rows={rows} showCaller={false} /></div>
    </div>
  );
}
