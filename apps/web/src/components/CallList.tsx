import Link from "next/link";
import { CALL_LABEL } from "@pod/shared/rules";
import { price, short, sym } from "@/lib/format";
import type { CallRow } from "@/lib/calls";

const STATUS = ["OPEN", "WON", "LOST", "VOID"];
const TONE = ["text-mute", "text-lime", "text-pink", "text-mute"];
const ex = (k: "tx" | "address", v: string) => `https://explorer.solana.com/${k}/${v}?cluster=devnet`;

export default function CallList({ rows, showCaller = true }: { rows: CallRow[]; showCaller?: boolean }) {
  if (!rows.length) return <div className="py-8 text-center text-sm text-mute">No calls yet</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="text-left text-[11px] text-mute">
            <th className="py-1 pr-3 font-normal whitespace-nowrap">token</th>
            {showCaller && <th className="py-1 px-2 font-normal whitespace-nowrap">caller</th>}
            <th className="py-1 px-2 font-normal whitespace-nowrap">call</th>
            <th className="py-1 px-2 text-right font-normal whitespace-nowrap">entry</th>
            <th className="py-1 px-2 text-right font-normal whitespace-nowrap">curve</th>
            <th className="py-1 px-2 text-right font-normal whitespace-nowrap">result</th>
            <th className="py-1 pl-2 text-right font-normal whitespace-nowrap">devnet</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.pda} className="border-t border-line/60">
              <td className="py-1.5 pr-3 whitespace-nowrap"><Link className="hover:text-lime" href={`/t/${r.mint}`}>${sym(r.symbol ?? short(r.mint))}</Link></td>
              {showCaller && <td className="px-2 whitespace-nowrap"><Link className="num text-xs hover:text-lime" href={`/calls/${r.caller}`}>{short(r.caller)}</Link></td>}
              <td className="display px-2 whitespace-nowrap">{CALL_LABEL[r.kind]}</td>
              <td className="num px-2 text-right text-xs whitespace-nowrap">{price(r.entry_price)}</td>
              <td className="num px-2 text-right text-xs text-mute whitespace-nowrap">{r.progress_bps != null ? `${(r.progress_bps / 100).toFixed(0)}%` : "–"}</td>
              <td className={`num px-2 text-right text-xs font-bold whitespace-nowrap ${TONE[r.status]}`}>{STATUS[r.status]}{r.status !== 0 && r.ret_bps ? ` ${(r.ret_bps / 100).toFixed(0)}%` : ""}</td>
              <td className="pl-2 text-right text-xs whitespace-nowrap">
                <a className="hover:text-lime" href={ex("address", r.pda)} target="_blank" rel="noreferrer">acct</a>
                {r.tx_sig && <> · <a className="hover:text-lime" href={ex("tx", r.tx_sig)} target="_blank" rel="noreferrer">call</a></>}
                {r.resolve_sig && <> · <a className="hover:text-lime" href={ex("tx", r.resolve_sig)} target="_blank" rel="noreferrer">graded</a></>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
