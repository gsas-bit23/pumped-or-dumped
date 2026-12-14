/** Route-change placeholder: a runner warming up on the track (pure CSS, no fake numbers). */
export default function Loading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4" role="status" aria-live="polite">
      <div className="track-surface relative h-3 w-56 overflow-hidden rounded-full ring-2 ring-ink" aria-hidden>
        <div className="loading-bar absolute inset-y-0 left-0 w-1/3 rounded-full bg-flag" />
      </div>
      <span className="kicker text-ink2">On your marks…</span>
    </div>
  );
}
