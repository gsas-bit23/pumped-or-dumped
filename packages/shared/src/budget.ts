// CoinGecko credit accounting + kill-switch. Prices from the Analyst plan: 1 credit per REST call,
// 0.1 credit per WebSocket message received.
export const WS_CREDIT = 0.1;
export const REST_CREDIT = 1;

export function credits(wsMessages: number, restCalls: number): number {
  return Math.round((wsMessages * WS_CREDIT + restCalls * REST_CREDIT) * 10) / 10;
}

export type Level = "ok" | "tight" | "killed";
/**
 * ok      -> everything allowed
 * tight   -> >= 80% of the daily cap: G5 (pool stats) dropped, on-demand G2/G3 still allowed
 * killed  -> >= cap: only G4 (new tokens/graduations) stays; G5/G2/G3 dropped, REST only from cache
 */
export function budgetLevel(creditsToday: number, cap: number): Level {
  if (creditsToday >= cap) return "killed";
  if (creditsToday >= cap * 0.8) return "tight";
  return "ok";
}
export function channelAllowed(channel: "G4" | "G5" | "G2" | "G3", level: Level): boolean {
  if (channel === "G4") return true;
  if (level === "killed") return false;
  if (level === "tight") return channel !== "G5";
  return true;
}
/** REST allowed when not killed (backfill also stops at its own total budget). */
export function restAllowed(level: Level, essential = false): boolean {
  return level !== "killed" || essential;
}
