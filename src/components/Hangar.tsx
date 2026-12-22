"use client";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { onAction } from "@/lib/routes";
import type { Propulsion } from "@/lib/mission";
import { useSaved } from "@/state/store";
import { ENGINE_INFO, PARTS, type Finish, type PartId, type ViewMode } from "@/three/ship";
import Stage from "@/three/Stage";
import type { ViewerApi } from "@/three/HangarScene";
import Choice from "./Choice";

const Scene = dynamic(() => import("@/three/HangarScene"), { ssr: false });

export default function Hangar() {
  const { finish, propulsion, setFinish, setPropulsion } = useSaved();
  const [mode, setMode] = useState<ViewMode>("solid"), [open, setOpen] = useState(false), [sel, setSel] = useState<PartId | null>(null), [tune, setTune] = useState(false);
  const api = useRef<ViewerApi>({ zoom: () => {}, turn: () => {} }).current;
  useEffect(() => onAction((a) => a === "explode" && setOpen((o) => !o)), []);
  const parts = PARTS.map((p) => (p.id === "engine" ? { ...p, ...ENGINE_INFO[propulsion] } : p)), info = parts.find((p) => p.id === sel);
  const keys = (e: React.KeyboardEvent) => {
    const m: Record<string, () => void> = { ArrowLeft: () => api.turn(-0.15, 0), ArrowRight: () => api.turn(0.15, 0), ArrowUp: () => api.turn(0, -0.12), ArrowDown: () => api.turn(0, 0.12), "+": () => api.zoom(0.85), "=": () => api.zoom(0.85), "-": () => api.zoom(1.18), Escape: () => setSel(null) };
    if (m[e.key]) { e.preventDefault(); m[e.key](); }
  };
  return (
    <main className="relative h-svh min-h-[620px] overflow-hidden bg-[radial-gradient(70%_60%_at_60%_45%,#14161a,#000)]">
      <div className="absolute inset-0" data-cursor="Drag to turn" tabIndex={0} role="application" aria-label="Spacecraft viewer. Arrow keys rotate, plus and minus zoom, Escape clears the selection." onKeyDown={keys}>
        <Stage className="h-full" env={0.75} fov={30} shadows fallback={<Image src="/plates/vehicle.webp" alt="The Meridian spacecraft" fill sizes="100vw" className="object-cover" unoptimized />}>
          {(tier) => <Scene tier={tier} mode={mode} open={open} selected={sel} onSelect={setSel} api={api} />}
        </Stage>
      </div>

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-5 pb-24 pt-6 md:px-10 md:pb-9 md:pt-28">
        <div className="pointer-events-auto max-w-[19rem] self-start">
          <AnimatePresence mode="wait" initial={false}>
            {info ? (
              <motion.div key={info.id + info.name} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                <motion.h1 layoutId={`part-${info.id}`} layout="position" className="text-3xl font-medium leading-tight md:text-4xl" style={{ fontStretch: "115%" }}>{info.name}</motion.h1>
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
                  <p className="mt-3 text-platinum/85">{info.does}</p>
                  <dl className="mt-4 text-sm">{info.specs.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-t border-line py-2"><dt className="soft">{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
                  <button className="btn btn-line mt-3" onClick={() => setSel(null)}>Whole ship</button>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div key="all" exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                <h1 className="display text-[clamp(2.8rem,6vw,6rem)]">Meridian</h1>
                <p className="mt-3 text-platinum/85 max-md:hidden">Crewed transport, 62 metres. Select any part to inspect it.</p>
                <ul className="mt-5 max-md:hidden">
                  {parts.map((p) => <li key={p.id}><button className="flex min-h-9 items-center text-left text-silver transition-[color,transform] duration-300 hover:translate-x-1.5 hover:text-platinum" onClick={() => setSel(p.id)}><motion.span layoutId={`part-${p.id}`} layout="position">{p.name}</motion.span></button></li>)}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="pointer-events-auto flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <label className={`md:hidden ${tune ? "hidden" : ""}`}><span className="sr-only">Component</span>
            <select value={sel ?? ""} onChange={(e) => setSel((e.target.value || null) as PartId | null)} className="btn glass w-full appearance-none text-center">
              <option value="">Select a component</option>{parts.map((p) => <option key={p.id} value={p.id} className="bg-black">{p.name}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button className="btn btn-solid" aria-pressed={open} onClick={() => setOpen(!open)}>{open ? "Reassemble" : "Exploded view"}</button>
            <button className="btn btn-line !w-11 !p-0" aria-label="Zoom in" onClick={() => api.zoom(0.8)}>+</button>
            <button className="btn btn-line !w-11 !p-0" aria-label="Zoom out" onClick={() => api.zoom(1.25)}>−</button>
            <button className="btn btn-line ml-auto md:hidden" aria-expanded={tune} onClick={() => setTune(!tune)}>{tune ? "Done" : "Configure"}</button>
          </div>
          <div className={`grid gap-3 max-md:order-first max-md:rounded-2xl max-md:bg-black/75 max-md:p-3 md:flex md:gap-5 ${tune ? "" : "max-md:hidden"}`}>
            <Choice<ViewMode> label="View" value={mode} onChange={setMode} options={[["solid", "Solid"], ["wireframe", "Wire"], ["xray", "X-ray"]]} />
            <Choice<Finish> label="Hull" value={finish} onChange={setFinish} options={[["titanium", "Titanium"], ["ceramic", "Ceramic"], ["carbon", "Carbon"]]} />
            <Choice<Propulsion> label="Engine" value={propulsion} onChange={setPropulsion} options={[["chemical", "Methalox"], ["nuclear", "Nuclear"], ["ion", "Ion"]]} />
          </div>
        </div>
      </div>
    </main>
  );
}
