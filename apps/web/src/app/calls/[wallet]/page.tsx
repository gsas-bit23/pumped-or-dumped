import Link from "next/link";
import { notFound } from "next/navigation";
import { callsBy, leaderboard } from "@/lib/calls";
import CallList from "@/components/CallList";
import CgBadge from "@/components/CgBadge";
import { isMint, short } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/calls/[wallet]">) {
  const { wallet } = await params;
  return { title: isMint(wallet) ? `Calls by ${short(wallet)}` : "Caller not found", alternates: { canonical: `/calls/${wallet}` }, robots: { index: false } };
}

export default async function WalletCalls({ params }: PageProps<"/calls/[wallet]">) {
  const { wallet } = await params;
  if (!isMint(wallet)) notFound();
  const rows = await callsBy(wallet).catch(() => []);
  const [s] = leaderboard(rows);
  return (
    <div className="space-y-5">
      <header>
        <Link href="/calls" className="tap text-sm font-semibold text-track underline underline-offset-2">← Leaderboard</Link>
        <div className="kicker mt-3 text-track">Practice caller · devnet</div>
        <h1 className="display num mt-1 text-3xl sm:text-4xl">{short(wallet, 6)}</h1>
        <a className="tap text-xs text-ink2 underline" href={`https://explorer.solana.com/address/${wallet}?cluster=devnet`} target="_blank" rel="noreferrer">View wallet on Solana Explorer (devnet)</a>
      </header>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["Calls", s?.calls ?? 0], ["Right", s?.accuracy != null ? `${(s.accuracy * 100).toFixed(0)}%` : "–"], ["Won", s?.won ?? 0], ["Lost", s?.lost ?? 0]] as const).map(([l, v]) => (
          <div key={l} className="card p-4">
            <dt className="text-xs text-ink2">{l}</dt>
            <dd className="num text-3xl font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <section className="card p-4" aria-label="Calls">
        <div className="mb-2 flex justify-end"><CgBadge /></div>
        <CallList rows={rows} showCaller={false} />
      </section>
    </div>
  );
}
