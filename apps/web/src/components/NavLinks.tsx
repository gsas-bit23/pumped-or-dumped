"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/", "Race", "🏁"],
  ["/study", "Results", "📸"],
  ["/calls", "Calls", "📣"],
  ["/docs", "Guide", "📖"],
] as const;

export default function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname() || "/";
  return NAV.map(([href, label, icon]) => {
    const active = href === "/" ? path === "/" || path.startsWith("/t/") : path.startsWith(href);
    return mobile ? (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-[44px] items-center justify-center gap-1 text-[13px] font-bold ${active ? "bg-ink text-white" : "text-ink2"}`}
      >
        <span aria-hidden>{icon}</span>
        {label}
      </Link>
    ) : (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`rounded-full px-3.5 py-2 text-sm font-bold transition-colors ${active ? "bg-ink text-white" : "text-ink2 hover:bg-paper2"}`}
      >
        {label}
      </Link>
    );
  });
}
