"use client";
import { useEffect, useRef } from "react";

/** Over 3D surfaces the pointer becomes a reticle that names what a drag or click will do. */
export default function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    const el = ref.current!, label = el.lastElementChild as HTMLElement;
    document.documentElement.classList.add("has-cursor");
    let x = 0, y = 0, cx = 0, cy = 0, raf = 0, on = false, down = false;
    const loop = () => {
      const vx = x - cx, vy = y - cy;
      cx += vx * 0.35; cy += vy * 0.35;
      const v = Math.min(1, Math.hypot(vx, vy) / 90);
      el.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      (el.firstElementChild as HTMLElement).style.transform = `translate(-50%,-50%) rotate(${Math.atan2(vy, vx)}rad) scale(${(down ? 0.7 : 1) * (1 + v * 0.6)},${(down ? 0.7 : 1) * (1 - v * 0.35)})`;
      raf = Math.abs(vx) + Math.abs(vy) > 0.1 || v > 0.01 ? requestAnimationFrame(loop) : 0;
    };
    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      const t = e.target as HTMLElement, zone = t.closest?.<HTMLElement>("[data-cursor]");
      const show = Boolean(zone) && (t.tagName === "CANVAS" || t.closest(".cursor-zone") !== null);
      if (show !== on) { on = show; el.style.opacity = on ? "1" : "0"; if (on) { cx = x; cy = y; } }
      if (zone) label.textContent = zone.dataset.cursor!;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const press = (e: PointerEvent) => { down = e.type === "pointerdown"; if (!raf) raf = requestAnimationFrame(loop); };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", press);
    addEventListener("pointerup", press);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("has-cursor");
      removeEventListener("pointermove", move); removeEventListener("pointerdown", press); removeEventListener("pointerup", press);
    };
  }, []);
  return (
    <div ref={ref} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50 opacity-0 transition-opacity duration-200">
      <span className="absolute size-9 rounded-full border border-platinum/80" />
      <span className="absolute left-7 top-2 whitespace-nowrap text-sm text-platinum" />
    </div>
  );
}
