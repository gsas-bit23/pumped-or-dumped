/** CoinGecko attribution (text credit + link, per the CoinGecko attribution guide). */
export default function CgBadge({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className={`inline-flex min-h-6 items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline ${onDark ? "text-white/85" : "text-mute"} ${className}`}
    >
      Data by Coingecko API
    </a>
  );
}
