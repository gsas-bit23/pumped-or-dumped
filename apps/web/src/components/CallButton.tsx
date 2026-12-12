"use client";
import Link from "next/link";

/** Opens the graduation-call flow (devnet) on the token page. */
export default function CallButton({ mint, disabled, className = "" }: { mint: string; symbol?: string | null; disabled?: boolean; className?: string }) {
  if (disabled) return <span className={`rounded-2xl bg-panel2 py-2.5 text-center font-bold text-mute ${className}`}>Graduated</span>;
  return (
    <Link href={`/t/${mint}#call`} className={`rounded-2xl bg-gold py-2.5 text-center font-extrabold text-bg hover:brightness-110 ${className}`}>
      Call it 📣
    </Link>
  );
}
