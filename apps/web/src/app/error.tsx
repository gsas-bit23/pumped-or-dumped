"use client";
import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <div className="checker mx-auto h-12 w-12 rounded-lg ring-[3px] ring-ink" aria-hidden />
      <h1 className="display mt-5 text-3xl">Yellow flag 🟨</h1>
      <p className="mt-3 text-ink2">Something went wrong loading this page — usually a hiccup with a live data source. Your data is fine; try again.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button onClick={reset} className="btn btn-flag">Try again</button>
        <Link href="/" className="btn btn-ghost">Back to the race</Link>
      </div>
    </div>
  );
}
