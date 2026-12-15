import Link from "next/link";
import { callsAll, leaderboard } from "@/lib/calls";
import CallList from "@/components/CallList";
import CgBadge from "@/components/CgBadge";
import { short } from "@/lib/format";
import { POD_PROGRAM_ID } from "@pod/shared/pod-program";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Practice calls & leaderboard",
  description: "Free practice predictions on pump.fun coins: call PUMPED or DUMPED, get graded automatically with CoinGecko prices, recorded on Solana devnet.",
  alternates: { canonical: "/calls" },
};

export default async function Calls() {
  const rows = await callsAll().catch(() => []);
  const lb = leaderboard(rows);
  const graded = rows.filter((r) => r.status === 1 || r.status === 2).length;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker text-track">Free practice · Solana devnet · no real money</div>
          <h1 className="display mt-1 text-4xl sm:text-5xl">Who calls it right?</h1>
          <p className="mt-2 max-w-2xl text-ink2">
            Pick a coin that&apos;s still racing, call <b className="text-pumpink">PUMPED</b>, <b className="text-dumpink">DUMPED</b> or <b className="text-flagink">FAST FINISH</b>, and POD grades it
            automatically (real CoinGecko prices for PUMPED and DUMPED, graduation time for FAST FINISH). Every call and every grade is saved on Solana devnet (a free test network), so anyone can check it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-ink2">
          <a className="tap underline underline-offset-2" href={`https://explorer.solana.com/address/${POD_PROGRAM_ID.toBase58()}?cluster=devnet`} target="_blank" rel="noreferrer">
            All calls on Solana Explorer
          </a>
          <CgBadge />
        </div>
      </header>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="chip px-3 py-1.5"><b className="num">{rows.length}</b> calls</span>
        <span className="chip px-3 py-1.5"><b className="num">{graded}</b> graded</span>
        <span className="chip px-3 py-1.5"><b className="num">{lb.length}</b> players</span>
        <Link href="/#race" className="btn btn-flag min-h-0 px-3 py-1.5 text-sm">Make a call →</Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <section className="card min-w-0 p-4" aria-labelledby="lb-h">
          <h2 id="lb-h" className="display mb-3 text-xl">Leaderboard</h2>
          {lb.length === 0 ? (
            <div className="py-8 text-center text-sm text-mute">No calls yet. <Link className="underline" href="/#race">Pick a runner</Link> and call it.</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink2">
                  <th scope="col" className="pb-1 font-semibold">#</th>
                  <th scope="col" className="pb-1 font-semibold">Wallet</th>
                  <th scope="col" className="pb-1 text-right font-semibold">Right</th>
                  <th scope="col" className="pb-1 text-right font-semibold">Won / lost</th>
                  <th scope="col" className="pb-1 text-right font-semibold">Open</th>
                </tr>
              </thead>
              <tbody>
                {lb.map((e, i) => (
                  <tr key={e.caller} className="border-t border-line">
                    <td className="py-2 text-ink2">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</td>
                    <td><Link className="tap num underline-offset-2 hover:underline" href={`/calls/${e.caller}`}>{short(e.caller)}</Link></td>
                    <td className="num text-right font-medium">{e.accuracy != null ? `${(e.accuracy * 100).toFixed(0)}%` : "–"}</td>
                    <td className="num text-right text-xs"><span className="text-pumpink">{e.won}</span> / <span className="text-dumpink">{e.lost}</span></td>
                    <td className="num text-right text-xs text-ink2">{e.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="card min-w-0 p-4" aria-labelledby="latest-h">
          <h2 id="latest-h" className="display mb-3 text-xl">Latest calls</h2>
          <CallList rows={rows.slice(0, 50)} />
        </section>
      </div>
    </div>
  );
}
