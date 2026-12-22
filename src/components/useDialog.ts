"use client";
import { useEffect, type RefObject } from "react";

/** Focus containment, Escape to close, and focus return for overlays. */
export function useDialog(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input")].filter((n) => n.tabIndex >= 0);
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1)?.focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0]?.focus(); }
    };
    addEventListener("keydown", key);
    return () => { removeEventListener("keydown", key); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, [open, close, ref]);
}
