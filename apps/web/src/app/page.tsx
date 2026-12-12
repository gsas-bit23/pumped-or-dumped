import RaceTrack from "@/components/RaceTrack";
import GradColumn from "@/components/GradColumn";
import { sel } from "@/lib/db";
import type { Frame, GradRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [fr, grads] = await Promise.all([
    sel<{ frame: Frame }>("pod_radar?id=eq.race&select=frame").catch(() => []),
    sel<GradRow>(
      "pod_graduations?launchpad=eq.pumpfun&source=eq.live&order=graduated_at.desc&limit=7&select=mint,launchpad,name,symbol,image,graduated_at,helius_at,cg_at,lag_ms,first_source,ttg_s,ret_1h,verdict,stage,note",
    ).catch(() => []),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0">
        <RaceTrack initial={fr[0]?.frame ?? null} />
      </div>
      <div className="min-w-0 lg:pt-[76px]">
        <GradColumn initial={grads} />
      </div>
    </div>
  );
}
