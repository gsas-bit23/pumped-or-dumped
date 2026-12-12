import Link from "next/link";
import { callsAll, leaderboard } from "@/lib/calls";
import CallList from "@/components/CallList";
import CgBadge from "@/components/CgBadge";
import { short } from "@/lib/format";
import { POD_PROGRAM_ID } from "@pod/shared/pod-program";

export const dynamic = "force-dynamic";
export const metadata = { title: "Graduation calls — POD" };

export default async function Calls() {
  const rows = await callsAll().catch(() => []);
  const lb = leaderboard(rows);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-bold tracking-widest text-lime">GRADUATION CALLS · SOLANA DEVNET</div>
          <h1 className="display text-4xl sm:text-5xl">Who calls it right?</h1>
        </div>
        <div className="flex items-center gap-3 text-xs text-mute">
          <a className="underline" href={`https://explorer.solana.com/address/${POD_PROGRAM_ID.toBase58()}?cluster=devnet`} target="_blank" rel="noreferrer">program {short(POD_PROGRAM_ID.toBase58())}</a>
          <CgBadge />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="card min-w-0 p-4">
          <h2 className="display mb-2 text-xl">Leaderboard</h2>
          {lb.length === 0 ? (
            <div className="py-8 text-center text-sm text-mute">No calls yet. <Link className="underline" href="/">Pick a runner</Link> and call it.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] text-mute"><th className="font-normal">#</th><th className="font-normal">wallet</th><th className="text-right font-normal">accuracy</th><th className="text-right font-normal">W/L</th><th className="text-right font-normal">open</th></tr></thead>
              <tbody>
                {lb.map((e, i) => (
                  <tr key={e.caller} className="border-t border-line/60">
                    <td className="py-1.5 text-mute">{i + 1}</td>
                    <td><Link className="num hover:text-lime" href={`/calls/${e.caller}`}>{short(e.caller)}</Link></td>
                    <td className="num text-right font-bold">{e.accuracy != null ? `${(e.accuracy * 100).toFixed(0)}%` : "–"}</td>
                    <td className="num text-right text-xs"><span className="text-lime">{e.won}</span>/<span className="text-pink">{e.lost}</span></td>
                    <td className="num text-right text-xs text-mute">{e.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card min-w-0 p-4">
          <h2 className="display mb-2 text-xl">Latest calls</h2>
          <CallList rows={rows.slice(0, 50)} />
        </div>
      </div>
    </div>
  );
}
