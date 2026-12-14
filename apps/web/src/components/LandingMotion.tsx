"use client";
import { useEffect } from "react";

/**
 * Landing-page choreography, loaded lazily and skipped entirely under prefers-reduced-motion:
 * Lenis smooth scroll, GSAP ScrollTrigger reveals, the pinned "photo wall" where real verdict stamps slam down
 * one by one as you scroll, and count-ups that land on the real numbers already rendered by the server.
 */
export default function LandingMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let dead = false;
    let cleanup = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis")]);
      if (dead) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ lerp: 0.12, prevent: (n: HTMLElement) => !!n.closest?.("[data-lenis-prevent],[role=dialog]") });
      lenis.on("scroll", ScrollTrigger.update);
      const raf = (t: number) => lenis.raf(t * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);

      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) =>
          gsap.from(el, { opacity: 0, y: 28, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%" } }),
        );
        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
          const to = Number(el.dataset.count);
          if (!isFinite(to)) return;
          const dec = Number(el.dataset.dec || 0);
          const pre = el.dataset.prefix || "";
          const suf = el.dataset.suffix || "";
          const o = { v: 0 };
          gsap.to(o, {
            v: to,
            duration: 1.4,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 85%" },
            onUpdate: () => (el.textContent = `${pre}${o.v.toFixed(dec)}${suf}`),
          });
        });
        const mm = gsap.matchMedia();
        const wall = document.querySelector<HTMLElement>("[data-wall]");
        if (wall) {
          const stamps = gsap.utils.toArray<HTMLElement>("[data-stamp]", wall);
          const runner = wall.querySelector<HTMLElement>("[data-wall-runner]");
          mm.add("(min-width: 900px)", () => {
            const tl = gsap.timeline({
              scrollTrigger: { trigger: wall, start: "top top+=72", end: "+=140%", scrub: 0.6, pin: true, anticipatePin: 1 },
            });
            if (runner) tl.fromTo(runner, { xPercent: 0 }, { xPercent: 100, ease: "none", duration: stamps.length }, 0);
            stamps.forEach((s, i) =>
              tl.fromTo(s, { opacity: 0, scale: 2.4, rotate: -18 }, { opacity: 1, scale: 1, rotate: -9, ease: "back.out(2.2)", duration: 0.6 }, i * 0.9),
            );
          });
          mm.add("(max-width: 899px)", () => {
            gsap.fromTo(stamps, { opacity: 0, scale: 2.2, rotate: -18 }, { opacity: 1, scale: 1, rotate: -9, ease: "back.out(2)", duration: 0.45, stagger: 0.12, scrollTrigger: { trigger: wall, start: "top 70%" } });
          });
        }
      });
      cleanup = () => {
        ctx.revert();
        gsap.ticker.remove(raf);
        lenis.destroy();
      };
    })();
    return () => {
      dead = true;
      cleanup();
    };
  }, []);
  return null;
}
