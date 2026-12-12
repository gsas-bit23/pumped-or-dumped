import "server-only";
import { sel } from "./db";

/** Which CoinGecko pool to stream/chart for a mint: the post-graduation pool if graduated, else the bonding curve. */
export async function poolFor(mint: string): Promise<{ pool: string | null; graduated: boolean; createdAt: string | null; graduatedAt: string | null }> {
  const [g] = await sel<{ pool: string | null; curve: string | null; created_at: string | null; graduated_at: string }>(
    `pod_graduations?mint=eq.${mint}&select=pool,curve,created_at,graduated_at`,
  );
  if (g?.pool) return { pool: g.pool, graduated: true, createdAt: g.created_at, graduatedAt: g.graduated_at };
  const [t] = await sel<{ curve: string | null; created_at: string | null; graduated_at: string | null }>(`pod_tokens?mint=eq.${mint}&select=curve,created_at,graduated_at`);
  return { pool: t?.curve ?? g?.curve ?? null, graduated: !!g || !!t?.graduated_at, createdAt: t?.created_at ?? g?.created_at ?? null, graduatedAt: g?.graduated_at ?? t?.graduated_at ?? null };
}
