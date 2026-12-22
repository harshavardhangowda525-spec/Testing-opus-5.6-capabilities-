"use client";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { act, CHAPTERS, ROUTES } from "@/lib/routes";
import { live, useUi } from "@/state/store";
import { scrollToY } from "./Shell";
import { useDialog } from "./useDialog";

export const goChapter = (i: number) => {
  const el = document.getElementById("journey");
  if (el) scrollToY((el.offsetHeight - innerHeight) * (i / (CHAPTERS.length - 1)));
};

/** The one control that changes with the page. */
function Context() {
  const path = usePathname(), chapter = useUi((s) => s.chapter);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (path !== "/") return;
    let raf = 0;
    const f = () => { if (bar.current) bar.current.style.transform = `scaleX(${live.progress})`; raf = requestAnimationFrame(f); };
    f();
    return () => cancelAnimationFrame(raf);
  }, [path]);
  const cls = "flex min-h-11 items-center px-3 text-sm";
  if (path === "/")
    return (
      <div className="relative flex items-center">
        <button className={cls} aria-label="Previous chapter" onClick={() => goChapter(Math.max(0, chapter - 1))}>←</button>
        <span className="relative w-24 text-center text-sm" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={chapter} className="block" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}>{CHAPTERS[chapter]}</motion.span>
          </AnimatePresence>
          <span className="absolute inset-x-1 -bottom-1.5 h-px bg-platinum/20"><span ref={bar} className="block h-px origin-left scale-x-0 bg-platinum" /></span>
        </span>
        <button className={cls} aria-label="Next chapter" onClick={() => goChapter(Math.min(5, chapter + 1))}>→</button>
      </div>
    );
  if (path === "/vehicle") return <button className={cls} onClick={() => act("explode")}>Open or close hull</button>;
  if (path === "/system" || path === "/control") return <button className={cls} onClick={() => act("toggle-run")}>Pause or resume</button>;
  if (path === "/plan") return <button className={cls} onClick={() => act("reset")}>Start over</button>;
  return null;
}

export default function Nav() {
  const path = usePathname(), { menu, sound, set } = useUi();
  const panel = useRef<HTMLElement>(null);
  const close = useCallback(() => set({ menu: false }), [set]);
  useDialog(panel, menu, close);
  return (
    <header className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center md:bottom-auto md:top-5">
      <AnimatePresence initial={false} mode="popLayout">
        {menu ? (
          <motion.nav ref={panel} key="menu" layoutId="nav" role="dialog" aria-modal="true" aria-label="Menu" style={{ borderRadius: 28 }}
            className="glass pointer-events-auto fixed inset-3 z-50 flex flex-col justify-between !bg-black/95 p-6 md:p-12" transition={{ type: "spring", stiffness: 190, damping: 27 }}>
            <motion.div layout="position" className="flex items-center justify-between">
              <span className="display text-xl">AETHER</span>
              <button autoFocus className="btn btn-line" onClick={close}>Close</button>
            </motion.div>
            <ul className="my-auto">
              {ROUTES.map((r, i) => (
                <motion.li key={r.href} initial={{ opacity: 0, x: -36 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 + i * 0.045, ease: [0.16, 1, 0.3, 1], duration: 0.6 }}>
                  <Link href={r.href} onClick={close} aria-current={path === r.href ? "page" : undefined} className="group flex flex-wrap items-baseline gap-x-8 py-1.5">
                    <span className="display text-[clamp(2.6rem,min(11vw,13svh),8rem)] opacity-60 transition-[opacity,letter-spacing] duration-500 group-hover:tracking-[0] group-hover:opacity-100 group-aria-[current]:opacity-100">{r.name}</span>
                    <span className="soft hidden md:block">{r.line}</span>
                  </Link>
                </motion.li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-line" aria-pressed={sound} onClick={() => set({ sound: !sound })}>Sound {sound ? "on" : "off"}</button>
              <button className="btn btn-line" onClick={() => set({ menu: false, palette: true })}>Search commands</button>
            </div>
          </motion.nav>
        ) : (
          <motion.nav key="bar" layoutId="nav" aria-label="Main" style={{ borderRadius: 30 }} className="glass pointer-events-auto flex h-14 items-center gap-1 px-2" transition={{ type: "spring", stiffness: 230, damping: 28 }}>
            <Link href="/" className="display px-3 text-[1.05rem] max-sm:hidden" aria-label="AETHER home">AETHER</Link>
            <ul className="hidden items-center lg:flex">
              {ROUTES.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} aria-current={path === r.href ? "page" : undefined} className="relative flex min-h-11 items-center px-3.5 text-sm">
                    {path === r.href && <motion.span layoutId="nav-dot" className="absolute inset-x-0.5 inset-y-1 rounded-full bg-white/12" transition={{ type: "spring", stiffness: 320, damping: 30 }} />}
                    <span className="relative">{r.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <span className="mx-1 h-5 w-px bg-line max-sm:hidden" />
            <Context />
            <span className="mx-1 h-5 w-px bg-line" />
            <button className="hidden min-h-11 items-center px-3 text-sm md:flex" onClick={() => set({ palette: true })} aria-label="⌘K, open command palette" aria-keyshortcuts="Meta+K Control+K">⌘K</button>
            <button className="flex min-h-11 items-center px-4 text-sm font-medium" onClick={() => set({ menu: true })} aria-haspopup="dialog">Menu</button>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
