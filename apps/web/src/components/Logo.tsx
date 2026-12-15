import Link from "next/link";
import { podMarkSvg } from "@/lib/brand";

/** The POD mark alone (flag-pole + checkered-flag "P" on a cobalt tile). Use detail="simple" below ~36px. Decorative unless `title` is given. */
export function PodMark({ id = "podm", className = "", detail = "full", title }: { id?: string; className?: string; detail?: "full" | "simple"; title?: string }) {
  return (
    <span
      className={`block shrink-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: podMarkSvg({ id, detail }) }}
    />
  );
}

/** Header lockup: mark + POD wordmark (Bungee) + "PUMPED OR DUMPED" in stamp colours. */
export default function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 leading-none">
      <PodMark id="podm-hdr" className="h-9 w-9 transition-transform duration-300 ease-[var(--ease-pop)] group-hover:-translate-y-0.5 group-hover:-rotate-3 sm:h-10 sm:w-10" />
      <span className="flex flex-col">
        <span className="display text-[26px] leading-[0.95] text-ink sm:text-[28px]">POD</span>
        <span className="mt-[3px] text-[9.5px] font-bold uppercase leading-none tracking-[0.16em] sm:text-[10px]">
          <span className="text-pumpink">Pumped</span> <span className="text-mute">or</span> <span className="text-dumpink">Dumped</span>
          <span className="sr-only"> home</span>
        </span>
      </span>
    </Link>
  );
}
