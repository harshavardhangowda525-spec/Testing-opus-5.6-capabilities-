"use client";
import { motion, useReducedMotion, useSpring } from "framer-motion";
import type { ReactNode } from "react";

/** Pulls its child toward the pointer on a damped spring. */
export default function Magnetic({ children, strength = 0.28, className }: { children: ReactNode; strength?: number; className?: string }) {
  const still = useReducedMotion();
  const spring = { stiffness: 210, damping: 14, mass: 0.35 };
  const x = useSpring(0, spring), y = useSpring(0, spring);
  return (
    <motion.span
      className={`inline-flex ${className ?? ""}`}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (still || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onPointerLeave={() => { x.set(0); y.set(0); }}
    >
      {children}
    </motion.span>
  );
}
