"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Small line icons (currentColor) for the mobile tab bar: same on every device, unlike emoji. */
const I = {
  race: <path d="M5 21V4m0 0h11l-1.5 4L16 12H5" />,
  results: <><rect x="3.5" y="6.5" width="17" height="13" rx="2.5" /><circle cx="12" cy="13" r="3.5" /><path d="M8.5 6.5 10 4h4l1.5 2.5" /></>,
  calls: <><path d="M4 10v4h3l7 4V6l-7 4H4Z" /><path d="M18 9.5a4 4 0 0 1 0 5" /></>,
  guide: <><path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5V5.5Z" /><path d="M12 6v13.5" /></>,
};
const NAV = [
  ["/", "Race", I.race],
  ["/study", "Results", I.results],
  ["/calls", "Calls", I.calls],
  ["/docs", "Guide", I.guide],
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
        className={`flex min-h-[44px] items-center justify-center gap-1.5 text-[13px] font-bold ${active ? "bg-ink text-white" : "text-ink2"}`}
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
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
