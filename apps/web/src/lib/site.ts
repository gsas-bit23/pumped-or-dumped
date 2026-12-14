/** Canonical site origin: explicit NEXT_PUBLIC_SITE_URL, else the Vercel production domain, else this deployment's URL. */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
export const SITE_NAME = "POD — Pumped or Dumped";
export const SITE_DESC =
  "Before you ape a pump.fun coin, watch the live race to graduation and see how graduates usually end up 1 hour later. Free practice calls on Solana devnet. Data by CoinGecko API.";
