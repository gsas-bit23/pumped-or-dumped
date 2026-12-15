import type { Metadata, Viewport } from "next";
import { Bungee, Rubik, DM_Mono } from "next/font/google";
import "./globals.css";
import WalletBits from "@/components/WalletBits";
import CgBadge from "@/components/CgBadge";
import Providers from "@/components/Providers";
import NavLinks from "@/components/NavLinks";
import Logo, { PodMark } from "@/components/Logo";
import { SITE_DESC, SITE_NAME, siteUrl } from "@/lib/site";

const bungee = Bungee({ variable: "--font-bungee", weight: "400", subsets: ["latin"], display: "swap" });
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin"], display: "swap" });
const dmmono = DM_Mono({ variable: "--font-dmmono", weight: ["400", "500"], subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: "%s · POD" },
  description: SITE_DESC,
  alternates: { canonical: "/" },
  // no title/description here: Next fills them from each page's own metadata, so shared links match the page
  openGraph: { type: "website", siteName: "POD" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#2637d4", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bungee.variable} ${rubik.variable} ${dmmono.variable} antialiased`}>
      <body className="flex min-h-screen flex-col overflow-x-clip">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-white">
          Skip to content
        </a>
        <Providers>
          <header className="sticky top-0 z-40 border-b-[1.5px] border-line bg-paper/90 backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2 sm:px-5">
              <Logo />
              <nav aria-label="Main" className="ml-auto hidden items-center gap-1 sm:flex">
                <NavLinks />
              </nav>
              <div className="ml-auto flex h-11 items-center sm:ml-2">
                <WalletBits />
              </div>
            </div>
            <nav aria-label="Main mobile" className="grid grid-cols-4 border-t-[1.5px] border-line sm:hidden">
              <NavLinks mobile />
            </nav>
          </header>
          <main id="main" className="mx-auto w-full max-w-7xl min-h-[100svh] flex-1 px-3 py-5 sm:px-5 sm:py-8">
            {children}
          </main>
          <footer className="mt-10 border-t-[1.5px] border-line bg-card">
            <div className="checker-band h-2 w-full" aria-hidden />
            <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-6 text-sm text-mute sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-2">
                  <PodMark id="podm-ftr" detail="simple" className="h-7 w-7" />
                  <span className="display text-lg text-ink">POD</span>
                </span>
                <span>Not financial advice. Practice calls use Solana devnet — no real money.</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <CgBadge />
                <a className="tap underline-offset-2 hover:underline" href="https://github.com/gsas-bit23/pumped-or-dumped" target="_blank" rel="noreferrer">GitHub</a>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
