import Link from "next/link";
import { CALL_LABEL } from "@pod/shared/rules";
import { price, short, sym } from "@/lib/format";
import type { CallRow } from "@/lib/calls";

const STATUS = ["OPEN", "WON", "LOST", "VOID"];
const TONE = ["bg-paper2 text-ink2", "bg-pump text-ink", "bg-dumpink text-white", "bg-paper2 text-mute"];
const KIND_TONE = ["text-pumpink", "text-dumpink", "text-flagink"];
const ex = (k: "tx" | "address", v: string) => `https://explorer.solana.com/${k}/${v}?cluster=devnet`;

function Result({ r }: { r: CallRow }) {
  return (
    <span className={`num inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold ${TONE[r.status]}`}>
      {STATUS[r.status]}
      {r.status !== 0 && r.ret_bps ? ` ${(r.ret_bps / 100).toFixed(0)}%` : ""}
    </span>
  );
}
function Proof({ r }: { r: CallRow }) {
  return (
    <span className="inline-flex gap-2">
      <a className="tap text-track underline underline-offset-2" href={ex("address", r.pda)} target="_blank" rel="noreferrer">saved</a>
      {r.tx_sig && <a className="tap text-track underline underline-offset-2" href={ex("tx", r.tx_sig)} target="_blank" rel="noreferrer">call tx</a>}
      {r.resolve_sig && <a className="tap text-track underline underline-offset-2" href={ex("tx", r.resolve_sig)} target="_blank" rel="noreferrer">graded tx</a>}
    </span>
  );
}

/** Practice calls: cards on phones, a table from 640px up. Every row links to its devnet proof. */
export default function CallList({ rows, showCaller = true }: { rows: CallRow[]; showCaller?: boolean }) {
  if (!rows.length) return <div className="py-8 text-center text-sm text-mute">No calls yet.</div>;
  return (
    <>
      <ul className="space-y-2 sm:hidden">
        {rows.map((r) => (
          <li key={r.pda} className="rounded-xl border-[1.5px] border-line p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <Link className="tap display truncate text-[15px]" href={`/t/${r.mint}`}>${sym(r.symbol ?? short(r.mint))}</Link>
              <Result r={r} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink2">
              <span className={`display ${KIND_TONE[r.kind] ?? ""}`}>{CALL_LABEL[r.kind]}</span>
              <span>at <span className="num">{price(r.entry_price)}</span></span>
              <span>race <span className="num">{r.progress_bps != null ? `${(r.progress_bps / 100).toFixed(0)}%` : "–"}</span></span>
              {showCaller && <Link className="tap num underline" href={`/calls/${r.caller}`}>{short(r.caller)}</Link>}
            </div>
            <div className="mt-1 text-xs"><Proof r={r} /></div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto sm:block" tabIndex={0} role="region" aria-label="Calls table">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink2">
              <th scope="col" className="py-1.5 pr-3 font-semibold">Coin</th>
              {showCaller && <th scope="col" className="px-2 font-semibold">Caller</th>}
              <th scope="col" className="px-2 font-semibold">Call</th>
              <th scope="col" className="px-2 text-right font-semibold">Price at call</th>
              <th scope="col" className="px-2 text-right font-semibold">Race %</th>
              <th scope="col" className="px-2 text-right font-semibold">Result</th>
              <th scope="col" className="pl-2 text-right font-semibold">Proof (devnet)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.pda} className="border-t border-line">
                <td className="py-2 pr-3 whitespace-nowrap"><Link className="tap font-semibold hover:text-track" href={`/t/${r.mint}`}>${sym(r.symbol ?? short(r.mint))}</Link></td>
                {showCaller && <td className="px-2 whitespace-nowrap"><Link className="tap num text-xs hover:text-track" href={`/calls/${r.caller}`}>{short(r.caller)}</Link></td>}
                <td className={`display px-2 text-sm whitespace-nowrap ${KIND_TONE[r.kind] ?? ""}`}>{CALL_LABEL[r.kind]}</td>
                <td className="num px-2 text-right text-xs whitespace-nowrap">{price(r.entry_price)}</td>
                <td className="num px-2 text-right text-xs text-ink2 whitespace-nowrap">{r.progress_bps != null ? `${(r.progress_bps / 100).toFixed(0)}%` : "–"}</td>
                <td className="px-2 text-right whitespace-nowrap"><Result r={r} /></td>
                <td className="pl-2 text-right text-xs whitespace-nowrap"><Proof r={r} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
