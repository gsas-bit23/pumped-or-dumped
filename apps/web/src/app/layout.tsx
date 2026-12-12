import type { Metadata, Viewport } from "next";
import { Lilita_One, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import WalletBits from "@/components/WalletBits";
import CgBadge from "@/components/CgBadge";
import Providers from "@/components/Providers";

const lilita = Lilita_One({ variable: "--font-lilita", weight: "400", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const jb = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")),
  title: "POD — Pumped or Dumped",
  description: "Live race of Solana memecoins up the pump.fun bonding curve, and what graduates really do next. Data by CoinGecko API.",
};
export const viewport: Viewport = { themeColor: "#070d1f" };

const nav = [
  ["/", "Race"],
  ["/study", "Study"],
  ["/calls", "Calls"],
  ["/docs", "Docs"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${lilita.variable} ${jakarta.variable} ${jb.variable} antialiased`}>
      <body className="flex min-h-screen flex-col overflow-x-hidden">
        <Providers>
        <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:gap-4 sm:px-5">
            <Link href="/" aria-label="POD home" className="leading-none">
              <span className="display block text-3xl text-lime sm:text-4xl">POD</span>
              <span className="block text-[10px] text-mute sm:text-xs">Pumped or Dumped</span>
            </Link>
            <nav className="ml-auto flex items-center gap-0 text-[13px] font-semibold sm:gap-2 sm:text-sm">
              {nav.map(([h, l]) => (
                <Link key={h} href={h} className="rounded-full px-1.5 py-1.5 text-fg/85 hover:bg-panel hover:text-lime sm:px-3.5">
                  {l}
                </Link>
              ))}
              <WalletBits />
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-5">{children}</main>
        <footer className="border-t border-line/70 py-5 text-center text-xs text-mute">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="display text-sm text-lime">POD</span>
            <span>Solana mainnet read-only · calls on devnet · not financial advice</span>
            <CgBadge />
          </div>
        </footer>
        </Providers>
      </body>
    </html>
  );
}
