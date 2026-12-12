// One-off: fill logos/names for graduations that have none (Helius DAS getAssetBatch). Run: node src/backfill-images.ts
import { select, ingest } from "./db.ts";
import { hrpc } from "./helius.ts";

const rows = await select<{ mint: string }>("pod_graduations?image=is.null&select=mint&limit=1000");
for (let i = 0; i < rows.length; i += 100) {
  const ids = rows.slice(i, i + 100).map((r) => r.mint);
  const r = await hrpc<any[]>("getAssetBatch", { ids });
  const out = (r ?? []).filter(Boolean).map((a) => ({ mint: a.id, image: a.content?.links?.image ?? a.content?.files?.[0]?.uri ?? null, name: a.content?.metadata?.name ?? null, symbol: a.content?.metadata?.symbol ?? null }));
  await ingest("pod_graduations", out, "mint");
  console.log("updated", out.length);
}
process.exit(0);
