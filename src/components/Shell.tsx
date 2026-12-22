"use client";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { live, useSaved, useUi } from "@/state/store";
import { ROUTES } from "@/lib/routes";
import Nav from "./Nav";
import Palette from "./Palette";
import Cursor from "./Cursor";
import HullAudio from "./HullAudio";
import SignalWatch from "./SignalWatch";

gsap.registerPlugin(ScrollTrigger);
let lenis: Lenis | null = null;

export function scrollToY(y: number, instant = false) {
  if (lenis) lenis.scrollTo(y, { immediate: instant, duration: 1.8 });
  else scrollTo({ top: y, behavior: "instant" });
}
export const lockScroll = (on: boolean) => { document.documentElement.style.overflow = on ? "hidden" : ""; if (on) lenis?.stop(); else lenis?.start(); };

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), still = useReducedMotion();
  const { palette, menu } = useUi();
  useEffect(() => { void useSaved.persist.rehydrate(); }, []);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = (lenis = new Lenis({ lerp: 0.1 }));
    l.on("scroll", () => { live.velocity = l.velocity; ScrollTrigger.update(); });
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); l.destroy(); lenis = null; };
  }, []);
  useEffect(() => { scrollToY(0, true); useUi.getState().set({ menu: false, palette: false }); }, [path]);
  useEffect(() => { lockScroll(palette || menu); }, [palette, menu]);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const g = (e.target as HTMLElement).closest?.<HTMLElement>(".glass");
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty("--gx", `${e.clientX - r.left}px`);
      g.style.setProperty("--gy", `${e.clientY - r.top}px`);
    };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  const name = ROUTES.find((r) => r.href === path)?.name ?? "AETHER";
  return (
    <MotionConfig reducedMotion="user">
      <a href="#content" className="btn btn-solid fixed left-4 top-4 z-[80] -translate-y-24 focus:translate-y-0">Skip to content</a>
      <Nav />
      <div id="content" key={path} tabIndex={-1} className="outline-none">{children}</div>
      {/* The arriving page is uncovered by a horizon line that opens outward. */}
      <AnimatePresence mode="wait">
        {!still && path !== "/" && (
          <motion.div key={path} aria-hidden className="pointer-events-none fixed inset-0 z-40 grid place-items-center overflow-hidden">
            <motion.div className="absolute inset-x-0 top-0 h-1/2 origin-top border-b border-platinum/40 bg-black" initial={{ scaleY: 1 }} animate={{ scaleY: 0 }} transition={{ duration: 0.9, ease: [0.76, 0, 0.18, 1], delay: 0.28 }} />
            <motion.div className="absolute inset-x-0 bottom-0 h-1/2 origin-bottom bg-black" initial={{ scaleY: 1 }} animate={{ scaleY: 0 }} transition={{ duration: 0.9, ease: [0.76, 0, 0.18, 1], delay: 0.28 }} />
            <motion.p className="display relative text-6xl md:text-9xl" initial={{ opacity: 1, letterSpacing: "0.06em" }} animate={{ opacity: 0, letterSpacing: "-0.035em" }} transition={{ duration: 0.45, delay: 0.14 }}>{name}</motion.p>
          </motion.div>
        )}
      </AnimatePresence>
      <Palette />
      <SignalWatch />
      <Cursor />
      <HullAudio />
      <div className="grain" aria-hidden />
    </MotionConfig>
  );
}
