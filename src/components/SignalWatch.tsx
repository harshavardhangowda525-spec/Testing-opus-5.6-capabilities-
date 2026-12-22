"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { bodyById } from "@/lib/bodies";
import { useSaved, type Signal } from "@/state/store";

/** Announces each signal at the moment light would reach its destination, on whatever page you are. */
export default function SignalWatch() {
  const signals = useSaved((s) => s.signals);
  const [arrived, setArrived] = useState<Signal | null>(null);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    seen.current ??= Date.now();
    const since = seen.current;
    const timers = signals.filter((s) => s.arrives > since && s.arrives - Date.now() < 2 ** 31 - 1)
      .map((s) => setTimeout(() => { seen.current = Math.max(seen.current ?? 0, s.arrives); setArrived(s); }, Math.max(0, s.arrives - Date.now())));
    return () => timers.forEach(clearTimeout);
  }, [signals]);
  useEffect(() => { if (!arrived) return; const id = setTimeout(() => setArrived(null), 7000); return () => clearTimeout(id); }, [arrived]);
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-50 md:inset-x-auto md:bottom-8 md:right-8">
      <AnimatePresence>
        {arrived && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass max-w-sm rounded-2xl px-5 py-4">
            <p className="font-medium">Signal reached {bodyById(arrived.to).name}</p>
            <p className="soft mt-1 break-words">“{arrived.text}”</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
