import Link from "next/link";

/** POD wordmark: a checkered finish flag + Bungee letters. */
export default function Logo() {
  return (
    <Link href="/" aria-label="POD — Pumped or Dumped, home" className="group flex items-center gap-2 leading-none">
      <span className="checker block h-8 w-8 shrink-0 rounded-md ring-2 ring-ink transition-transform duration-300 group-hover:-rotate-6" aria-hidden />
      <span>
        <span className="display block text-2xl text-ink sm:text-[28px]">POD</span>
        <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-mute">Pumped or Dumped</span>
      </span>
    </Link>
  );
}
