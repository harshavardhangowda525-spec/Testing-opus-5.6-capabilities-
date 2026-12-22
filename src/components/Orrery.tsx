"use client";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { AU_KM, BODIES, bodyById, distanceKm, formatDuration, heliocentric, lightSeconds, type BodyId } from "@/lib/bodies";
import { onAction } from "@/lib/routes";
import { live, useSaved } from "@/state/store";
import Stage from "@/three/Stage";
import type { Clock } from "@/three/OrreryScene";
import Choice from "./Choice";

const Scene = dynamic(() => import("@/three/OrreryScene"), { ssr: false });
const SPEEDS = [0.01, 0.1, 1, 5, 20, 100, 365];
const speedName = (d: number) => (d < 1 ? `${Math.round(d * 24 * 10) / 10} hours a second` : d === 1 ? "1 day a second" : d === 365 ? "1 year a second" : `${d} days a second`);

/** Flat map for browsers without WebGL, driven by the same clock. */
function FlatMap({ clock, focus, onFocus }: { clock: Clock; focus: BodyId; onFocus: (b: BodyId) => void }) {
  const [, tick] = useState(0);
  useEffect(() => { let last = performance.now(); const id = setInterval(() => { const n = performance.now(); if (clock.running) clock.ms += ((n - last) / 1000) * clock.speed * 86400000; last = n; tick((t) => t + 1); }, 60); return () => clearInterval(id); }, [clock]);
  return (
    <svg viewBox="-60 -60 120 120" className="h-full w-full" role="group" aria-label="Map of the solar system">
      {BODIES.filter((b) => b.id !== "moon").map((b) => {
        const p = heliocentric(b, clock.ms), r = Math.hypot(p[0], p[1]) || 1, k = b.el ? (10 * Math.sqrt(r)) / r : 0;
        return <g key={b.id} onClick={() => onFocus(b.id)} className="cursor-pointer">{b.el && <circle r={10 * Math.sqrt(b.el[0])} fill="none" stroke="#aeb4bd" strokeOpacity={b.id === focus ? 0.8 : 0.25} strokeWidth=".15" />}<circle cx={p[0] * k} cy={-p[1] * k} r={Math.max(0.7, b.show * 1.4)} fill={b.colors[1]} /></g>;
      })}
    </svg>
  );
}

export default function Orrery() {
  const clock = useRef<Clock>({ ms: 0, speed: 1, running: true }).current;
  const [focus, setFocus] = useState<BodyId>("sun"), [run, setRun] = useState(true), [sp, setSp] = useState(2), [scale, setScale] = useState<"legible" | "true">("legible"), [ms, setMs] = useState(0), [text, setText] = useState("");
  const labels = useRef<HTMLDivElement>(null);
  const { signals, addSignal, clearSignals } = useSaved();
  const reset = () => { clock.ms = Date.now(); setSp(2); setRun(true); setFocus("sun"); setScale("legible"); };
  useEffect(() => { clock.ms = Date.now(); live.density = 0; live.thrust = 0.15; const id = setInterval(() => setMs(clock.ms), 200); setMs(clock.ms); return () => clearInterval(id); }, [clock]);
  useEffect(() => { clock.running = run; clock.speed = SPEEDS[sp]; }, [clock, run, sp]);
  useEffect(() => onAction((a) => { if (a === "toggle-run") setRun((r) => !r); if (a === "reset") reset(); }));
  const b = bodyById(focus), km = ms ? distanceKm(bodyById("earth"), b, ms) : 0, sunAu = ms ? Math.hypot(...heliocentric(b, ms)) : 0;
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    // Real time and real distance: the clock's fast-forward does not apply to light.
    const now = Date.now(), d = distanceKm(bodyById("earth"), b, now);
    addSignal({ id: now, text: text.trim().slice(0, 80), to: focus, sent: now, arrives: now + lightSeconds(d) * 1000, km: d });
    setText("");
  };
  const active = signals.filter((s) => s.to === focus);
  return (
    <main className="relative min-h-svh overflow-hidden bg-black md:h-svh">
      <div className="absolute inset-x-0 top-0 h-svh" data-cursor="Drag, or pick a world">
        <Stage className="h-full" far={2000} near={0.05} fov={38} fallback={<FlatMap clock={clock} focus={focus} onFocus={setFocus} />}>
          {(tier) => <Scene tier={tier} clock={clock} focus={focus} trueScale={scale === "true"} onFocus={setFocus} labels={labels} signals={signals} />}
        </Stage>
        <div ref={labels} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {BODIES.map((x) => <span key={x.id} className="invisible absolute left-0 top-0"><span className="ml-5 -mt-2.5 block text-[13px] text-platinum/80">{x.name}</span></span>)}
        </div>
      </div>
      <div className="pointer-events-none relative flex min-h-svh flex-col justify-between px-5 pb-24 pt-5 md:h-svh md:px-10 md:pb-8 md:pt-24">
        <aside className="pointer-events-auto w-full max-w-[21rem] max-md:mt-[52svh] max-md:max-w-none">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={focus} initial={{ opacity: 0, clipPath: "inset(0 100% 0 0)" }} animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
              <h1 className="display text-[clamp(3rem,6vw,6rem)]">{b.name}</h1>
              <p className="mt-2 text-platinum/85">{b.note}</p>
            </motion.div>
          </AnimatePresence>
          <h2 className="mt-5 text-sm font-medium">Measured</h2>
          <dl className="mt-1 text-sm">
            {([["Radius", `${b.radiusKm.toLocaleString("en")} km`], ["Surface gravity", `${b.gravity} m/s²`], ["Temperature", `${b.tempC} °C`], ...(b.periodDays ? [["Orbital period", b.periodDays > 1000 ? `${(b.periodDays / 365.25).toFixed(1)} years` : `${b.periodDays} days`]] : []), ...(focus !== "sun" ? [["From the Sun", `${sunAu.toFixed(3)} AU`]] : []), ...(focus !== "earth" ? [["From Earth", `${km > 1e7 ? `${(km / AU_KM).toFixed(3)} AU` : `${Math.round(km).toLocaleString("en")} km`}`], ["Signal delay", formatDuration(lightSeconds(km))]] : [])] as [string, string][])
              .map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line py-1.5"><dt className="soft">{k}</dt><dd className="num">{v}</dd></div>)}
          </dl>
          {focus !== "earth" && focus !== "sun" && (
            <form onSubmit={send} className="mt-3">
              <label htmlFor="sig" className="text-sm font-medium">Send a message at the speed of light</label>
              <div className="mt-1 flex gap-3"><input id="sig" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Is anyone there?" className="field !min-h-11 !text-base placeholder:text-silver" /><button className="btn btn-solid" disabled={!text.trim()}>Send</button></div>
              {active.map((s) => <Transit key={s.id} s={s} />)}
              {active.length > 0 && <button type="button" className="soft min-h-9 text-sm underline underline-offset-4" onClick={clearSignals}>Clear signals</button>}
            </form>
          )}
        </aside>
        <div className="pointer-events-auto mt-8 flex flex-col gap-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:gap-8">
            <div className="flex gap-2">
              <button className="btn btn-solid min-w-24" onClick={() => setRun(!run)}>{run ? "Pause" : "Play"}</button>
              <button className="btn btn-line" onClick={reset}>Reset to today</button>
            </div>
            <label className="block md:w-64"><span className="flex justify-between text-sm"><span className="num">{ms ? new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "…"}</span><span className="soft">{speedName(SPEEDS[sp])}</span></span>
              <input type="range" min={0} max={SPEEDS.length - 1} value={sp} aria-label="Simulation speed" aria-valuetext={speedName(SPEEDS[sp])} onChange={(e) => setSp(+e.target.value)} style={{ "--fill": `${(sp / (SPEEDS.length - 1)) * 100}%` } as React.CSSProperties} />
            </label>
            <Choice label="Distances" value={scale} onChange={setScale} options={[["legible", "Compressed"], ["true", "Proportional"]]} />
            <p className="soft max-w-[34ch] text-xs md:ml-auto">Illustrative: planet sizes{scale === "legible" ? ", orbit spacing" : ""} and playback speed. Positions, distances and delays are calculated from J2000 mean elements.</p>
          </div>
          <nav aria-label="Worlds" className="-mx-5 flex overflow-x-auto px-5 md:mx-0 md:px-0">
            {BODIES.map((x) => <button key={x.id} aria-pressed={x.id === focus} onClick={() => setFocus(x.id)} className="relative min-h-11 px-3 text-sm text-silver transition-colors first:pl-0 hover:text-platinum aria-pressed:text-platinum">{x.id === focus && <motion.span layoutId="world" className="absolute inset-x-3 bottom-1.5 h-px bg-platinum" />}{x.name}</button>)}
          </nav>
        </div>
      </div>
    </main>
  );
}

function Transit({ s }: { s: { text: string; sent: number; arrives: number } }) {
  const [now, setNow] = useState(() => Date.now());
  const done = now >= s.arrives;
  useEffect(() => { if (done) return; const id = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(id); }, [done]);
  return (
    <div className="mt-2 text-sm">
      <div className="flex justify-between gap-3"><span className="truncate">“{s.text}”</span><span className="num soft shrink-0">{done ? "Arrived" : formatDuration((s.arrives - now) / 1000)}</span></div>
      <span className="mt-1 block h-px bg-platinum/20"><span className="block h-px origin-left bg-platinum" style={{ transform: `scaleX(${Math.min(1, (now - s.sent) / (s.arrives - s.sent))})` }} /></span>
    </div>
  );
}
