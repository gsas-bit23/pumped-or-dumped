/**
 * Columns the browser gets, for both REST selects and Realtime `select`. Realtime sends the full changed row unless
 * `select` is set, and a whole row read by a server page ends up in the HTML, so always use these lists. The worker's
 * provider receive times and comparisons stay server-side.
 */
export const GRAD_CARD_COLS = "mint,launchpad,name,symbol,image,graduated_at,ttg_s,ret_1h,verdict,stage,source,note";
export const GRAD_PAGE_COLS = "mint,name,symbol,image,created_at,graduated_at,ttg_s,ret_5m,ret_1h,ret_6h,ret_24h,peak_1h,mdd_24h,verdict,note";
export const TOKEN_COLS =
  "mint,launchpad,curve,name,symbol,image,created_at,creator,dev_buy_pct,sniper_pct,snipers,sniper_wallets,mint_auth,freeze_auth,enriched,progress,sol_raised,quote_symbol,quote_raised,price_sol,velocity,eta_s,status,tracked,graduated_at,buyers_m5,sellers_m5,mayhem,top_holder_pct,buyers_24h,sellers_24h,updated_at";
export const TRADE_COLS = "tx,t,side,amount,usd,price_usd,wallet";
export const CANDLE_COLS = "i,t,o,h,l,c,v";
