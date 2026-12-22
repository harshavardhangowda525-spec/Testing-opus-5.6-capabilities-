"use client";
import { motion } from "framer-motion";
import { useId } from "react";

/** Segmented radio group with a sliding indicator. Native inputs supply the keyboard behaviour. */
export default function Choice<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; className?: string }) {
  const id = useId();
  return (
    <fieldset className={className}>
      <legend className="soft mb-2 text-sm">{label}</legend>
      <div className="flex rounded-full bg-white/[0.07] p-1">
        {options.map(([v, name]) => (
          <label key={v} className="relative flex min-h-10 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-platinum">
            <input type="radio" name={id} checked={v === value} onChange={() => onChange(v)} className="absolute inset-0 cursor-pointer opacity-0" />
            {v === value && <motion.span layoutId={id} className="absolute inset-0 rounded-full bg-platinum" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className={`relative transition-colors ${v === value ? "text-black" : ""}`}>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
