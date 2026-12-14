import Link from "next/link";
import CoinBuddy from "@/components/CoinBuddy";

export const metadata = { title: "Off the track (404)", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-10 text-center">
      <div className="track-surface relative h-28 w-full overflow-hidden rounded-[22px] ring-[3px] ring-ink" aria-hidden>
        <div className="checker absolute bottom-0 right-4 top-0 w-5" />
        <div className="absolute bottom-3 left-[38%] w-[72px] rotate-[70deg]">
          <CoinBuddy image={null} mint="404" symbol="404" size={72} idle className="h-auto w-full" />
        </div>
      </div>
      <div className="kicker mt-6 text-track">Error 404</div>
      <h1 className="display mt-1 text-4xl">Off the track!</h1>
      <p className="mt-3 text-ink2">This page tripped before the finish line. It may have moved, or the link is wrong.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-ink">Back to the race</Link>
        <Link href="/docs" className="btn btn-ghost">How POD works</Link>
      </div>
    </div>
  );
}
