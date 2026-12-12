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
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] text-mute">
            <th className="font-normal">token</th>
            {showCaller && <th className="font-normal">caller</th>}
            <th className="font-normal">call</th>
            <th className="text-right font-normal">entry</th>
            <th className="text-right font-normal">curve</th>
            <th className="text-right font-normal">result</th>
            <th className="text-right font-normal">devnet</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.pda} className="border-t border-line/60">
              <td className="py-1.5"><Link className="hover:text-lime" href={`/t/${r.mint}`}>${sym(r.symbol ?? short(r.mint))}</Link></td>
              {showCaller && <td><Link className="num text-xs hover:text-lime" href={`/calls/${r.caller}`}>{short(r.caller)}</Link></td>}
              <td className="display">{CALL_LABEL[r.kind]}</td>
              <td className="num text-right text-xs">{price(r.entry_price)}</td>
              <td className="num text-right text-xs text-mute">{r.progress_bps != null ? `${(r.progress_bps / 100).toFixed(0)}%` : "–"}</td>
              <td className={`num text-right text-xs font-bold ${TONE[r.status]}`}>{STATUS[r.status]}{r.status !== 0 && r.ret_bps ? ` ${(r.ret_bps / 100).toFixed(0)}%` : ""}</td>
              <td className="text-right text-xs">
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
