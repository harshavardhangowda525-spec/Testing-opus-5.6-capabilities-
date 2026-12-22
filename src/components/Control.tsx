"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { onAction } from "@/lib/routes";
import { VEHICLES } from "@/lib/mission";
import { comms, density, sample, T_END, T_START, type Channel, type Flight, type Sample } from "@/sim/ascent";
import { live, useSaved } from "@/state/store";
import Choice from "./Choice";
import { useFlight } from "./useFlight";

const clockText = (t: number) => { const a = Math.floor(Math.abs(t)); return `T${t < 0 ? "−" : "+"}${String(Math.floor(a / 3600)).padStart(2, "0")}:${String(Math.floor(a / 60) % 60).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`; };
/** The timeline gives ascent two thirds of its width; coasting is uneventful. */
const KNEE = 620, toPos = (t: number) => (t < KNEE ? ((t - T_START) / (KNEE - T_START)) * 0.66 : 0.66 + ((t - KNEE) / (T_END - KNEE)) * 0.34);
const toTime = (p: number) => (p < 0.66 ? T_START + (p / 0.66) * (KNEE - T_START) : KNEE + ((p - 0.66) / 0.34) * (T_END - KNEE));

export default function Control() {
  const plan = useSaved((s) => s.plan);
  const [loadPlan, setLoadPlan] = useState(false), [out, setOut] = useState<number | null>(null);
  const [run, setRun] = useState(true), [speed, setSpeed] = useState<"1" | "10" | "60">("10"), [t, setT] = useState(T_START);
  // The launcher lifts at most 22 t per flight; larger payloads fly as several.
  const payload = loadPlan ? Math.min(22, Math.max(1, plan.payloadT)) : 15;
  const nominal = useFlight({ payloadT: payload, engineOutAt: null });
  const altered = useFlight(out === null ? null : { payloadT: payload, engineOutAt: out });
  const flight = out === null ? nominal : altered ?? nominal;
  const ref = useRef(t);
  const seek = (v: number) => { ref.current = Math.max(T_START, Math.min(T_END, v)); setT(ref.current); };
  const reset = () => { seek(T_START); setOut(null); setRun(true); };
  useEffect(() => onAction((a) => { if (a === "toggle-run") setRun((r) => !r); if (a === "reset") reset(); }));
  useEffect(() => {
    if (!run || !flight) return;
    let raf = 0, last = performance.now(), shown = 0;
    const f = (n: number) => {
      ref.current = Math.min(T_END, ref.current + (Math.min(250, n - last) / 1000) * +speed);
      last = n;
      if (n - shown > 32) { shown = n; setT(ref.current); }
      if (ref.current >= T_END) setRun(false); else raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [run, speed, flight]);
  const s = flight ? sample(flight, t) : null;
  useEffect(() => { if (s) { live.density = Math.sqrt(density(s.alt * 1000) / 1.225); live.thrust = s.thrust / 7.6; } });
  useEffect(() => () => { live.thrust = 0; }, []);
  const controls = (
      <div className="mt-6 flex flex-col gap-5 md:flex-row md:flex-wrap md:items-end">
        <div className="flex gap-2">
          <button className="btn btn-solid min-w-28" onClick={() => { if (t >= T_END) seek(T_START); setRun(!run); }}>{run ? "Pause" : t >= T_END ? "Replay" : "Resume"}</button>
          <button className="btn btn-line" onClick={reset}>Restart</button>
        </div>
        <Choice label="Playback" value={speed} onChange={setSpeed} options={[["1", "Real time"], ["10", "10×"], ["60", "60×"]]} />
        <Choice label="Payload" value={loadPlan ? "plan" : "std"} onChange={(v) => { setLoadPlan(v === "plan"); setOut(null); }} options={[["std", "Standard 15 t"], ["plan", `Your ${VEHICLES[plan.vehicle].name}, ${Math.min(22, Math.max(1, plan.payloadT))} t`]]} />
        <div className="md:ml-auto md:text-right">
          <p className="mb-2 max-w-[44ch] text-sm text-silver">{out === null ? "What if an engine failed right now? The flight is solved again from this moment." : `Engine lost at ${clockText(out)}. The pale line is the flight that would have been.`}</p>
          {out === null ? <button className="btn btn-line" disabled={t < 0 || t > 155} onClick={() => setOut(Math.round(t * 4) / 4)}>{t >= 0 && t <= 155 ? "Fail an engine now" : "Available during first stage"}</button> : <button className="btn btn-line" onClick={() => setOut(null)}>Undo the failure</button>}
        </div>
      </div>
  );
  return (
    <main className="min-h-svh px-5 pb-28 pt-6 md:px-10 md:pb-10 md:pt-28">
      <h1 className="sr-only">Mission control</h1>
      {flight && s ? <Board {...{ flight, nominal: nominal ?? flight, s, t, seek, out }}>{controls}</Board> : <p className="soft grid min-h-[60svh] place-items-center" role="status">Solving the trajectory…</p>}
      <p className="soft mt-8 max-w-prose text-xs">Simulated data from a simplified two-stage planar model with fictional vehicle parameters. Not operational flight data.</p>
    </main>
  );
}

function Board({ flight, nominal, s, t, seek, out, children }: { children: React.ReactNode; flight: Flight; nominal: Flight; s: Sample; t: number; seek: (t: number) => void; out: number | null }) {
  const c = comms(s), past = flight.events.filter((e) => e.t <= t), next = flight.events.find((e) => e.t > t);
  const lost = past.some((e) => e.label === "Loss of signal");
  const phase = t < 0 ? "Countdown" : lost ? "Vehicle lost" : s.thrust > 0.01 ? (s.s1 > 0 ? "First-stage burn" : "Second-stage burn") : s.alt > 140 && flight.outcome === "orbit" && s.vel > 7 ? "In orbit" : "Coasting";
  const status: [string, string, boolean][] = [
    ["Propulsion", s.thrust > 0.01 ? (out !== null && t >= out && s.s1 > 0 ? "8 of 9 engines" : `${s.thrust.toFixed(2)} MN`) : "Off", out !== null && t >= out && s.s1 > 0],
    ["Structure", s.q > 28 ? "High load" : "Within limits", s.q > 28],
    ["Acceleration", `${s.acc.toFixed(1)} g`, s.acc > 3.9],
    ["Mass", `${s.mass.toFixed(0)} t`, false],
    ["Link", lost ? "Lost" : c.linked ? `${c.station}, ${c.delayMs.toFixed(1)} ms` : "Between stations", !c.linked || lost],
  ];
  return (
    <>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <p className="display num text-[clamp(2.9rem,7.4vw,7.5rem)]" role="timer">{clockText(t)}</p>
            <p className={`text-xl ${lost ? "text-caution" : ""}`}>{phase}</p>
          </div>
          <Timeline {...{ flight, t, seek }} />
          <div className="mt-6 grid gap-8 sm:grid-cols-2">
            <Chart label="Altitude" unit="km" ch="alt" {...{ flight, nominal, t, seek, out }} />
            <Chart label="Velocity" unit="km/s" ch="vel" {...{ flight, nominal, t, seek, out }} />
          </div>
        </div>
        <Orbit {...{ flight, nominal, s, t, out, linked: c.linked && !lost }} />
      </div>
      {children}
      <div className="mt-10 grid gap-10 md:grid-cols-3">
        <section aria-label="Propellant">
          <h2 className="mb-4 font-medium">Propellant</h2>
          <div className="flex h-32 gap-6">
            {([["First stage", s.s1, 395], ["Second stage", s.s2, 100]] as const).map(([n, k, tn]) => (
              <div key={n} className="flex gap-3"><div className="relative w-12 overflow-hidden rounded-md bg-white/[0.07]"><div className="absolute inset-0 origin-bottom bg-gradient-to-t from-[#7f838a] to-platinum" style={{ transform: `scaleY(${k})` }} /></div><div className="self-end text-sm"><p className="num text-2xl">{Math.round(k * 100)}%</p><p className="soft">{n}</p><p className="soft num">{(k * tn).toFixed(0)} t</p></div></div>
            ))}
          </div>
        </section>
        <section aria-label="Spacecraft status">
          <h2 className="mb-2 font-medium">Spacecraft</h2>
          <dl className="text-sm">{status.map(([k, v, warn]) => <div key={k} className="flex justify-between border-t border-line py-2"><dt className="soft">{k}</dt><dd className={`num ${warn ? "text-caution" : ""}`}>{warn && <span aria-label="Caution">▲ </span>}{v}</dd></div>)}</dl>
        </section>
        <section aria-label="Event log">
          <h2 className="mb-2 font-medium">Events</h2>
          <ol className="max-h-52 overflow-y-auto text-sm" data-lenis-prevent tabIndex={0} aria-label="Mission events, newest first">
            {next && <li className="soft flex gap-4 border-t border-line py-2"><span className="num w-20 shrink-0">in {Math.ceil(next.t - t)} s</span>{next.label}</li>}
            <AnimatePresence initial={false}>
              {[...past].reverse().map((e) => (
                <motion.li key={e.label} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden border-t border-line">
                  <button className="flex w-full gap-4 py-2 text-left hover:text-white" onClick={() => seek(e.t)}><span className="num soft w-20 shrink-0">{clockText(e.t).slice(0, 2)}{clockText(e.t).slice(5)}</span><span><span className={e.kind === "caution" ? "text-caution" : ""}>{e.label}</span><span className="soft block">{e.detail}</span></span></button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </section>
      </div>
    </>
  );
}

function Timeline({ flight, t, seek }: { flight: Flight; t: number; seek: (t: number) => void }) {
  return (
    <div className="relative mt-2">
      <input type="range" min={0} max={1} step={0.0005} value={toPos(t)} aria-label="Mission time" aria-valuetext={clockText(t)} onChange={(e) => seek(toTime(+e.target.value))} style={{ "--fill": `${toPos(t) * 100}%` } as React.CSSProperties} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-8">
        {flight.events.map((e) => <span key={e.label} className={`absolute top-[11px] h-2.5 w-px ${e.kind === "caution" ? "bg-caution" : "bg-platinum/60"}`} style={{ left: `${toPos(e.t) * 100}%` }} />)}
      </div>
    </div>
  );
}

const W = 320, H = 130, SPAN = 620;
function Chart({ label, unit, ch, flight, nominal, t, seek, out }: { label: string; unit: string; ch: Channel; flight: Flight; nominal: Flight; t: number; seek: (t: number) => void; out: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = ch === "alt" ? 320 : 9;
  // The window holds the ascent, then slides with the coast.
  const t1 = Math.max(SPAN, t + 40), t0 = t1 - SPAN - 20;
  const X = (v: number) => ((v - t0) / (t1 - t0)) * W, Y = (v: number) => H - (v / max) * H;
  const path = (f: Flight, to: number) => { let d = ""; for (let v = Math.max(t0, T_START); v <= to; v += 5) d += `${d ? "L" : "M"}${X(v).toFixed(1)} ${Y(sample(f, v)[ch]).toFixed(1)}`; return d; };
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return t0 + ((e.clientX - r.left) / r.width) * (t1 - t0); };
  const shown = hover ?? t, v = sample(flight, shown)[ch], x = X(shown);
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between"><span className="soft text-sm">{label}{hover !== null && <span className="num"> at {clockText(hover)}</span>}</span><span className="num text-2xl">{v.toFixed(ch === "alt" ? 1 : 2)} <span className="soft text-sm">{unit}</span></span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full cursor-crosshair touch-pan-y overflow-visible" role="img" aria-label={`${label}, ${v.toFixed(2)} ${unit}`} onPointerMove={(e) => setHover(Math.max(T_START, Math.min(T_END, at(e))))} onPointerLeave={() => setHover(null)} onClick={(e) => seek(at(e as unknown as React.PointerEvent))}>
        <rect width={W} height={H} fill="transparent" />
        {[0, 0.5, 1].map((k) => <g key={k}><line x1="0" x2={W} y1={H * k} y2={H * k} stroke="#e2e6ec" strokeOpacity=".12" vectorEffect="non-scaling-stroke" /><text x={W} y={H * k - 3} textAnchor="end" fontSize="8.5" fill="#a3a6ab">{(max * (1 - k)).toFixed(ch === "vel" && k === 0.5 ? 1 : 0)}</text></g>)}
        <path d={path(out === null ? flight : nominal, t1)} fill="none" stroke="#a3a6ab" strokeOpacity=".5" strokeWidth="1" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <path d={path(flight, t)} fill="none" stroke={out !== null ? "#e0a458" : "#eceae6"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <line x1={x} x2={x} y1="0" y2={H} stroke="#eceae6" strokeOpacity={hover === null ? 0.15 : 0.6} vectorEffect="non-scaling-stroke" />
        <circle cx={x} cy={Y(v)} r="3.5" fill="#fff" />
      </svg>
    </figure>
  );
}

function Orbit({ flight, nominal, s, t, out, linked }: { flight: Flight; nominal: Flight; s: Sample; t: number; out: number | null; linked: boolean }) {
  // Altitude is drawn at three times scale; at true scale the orbit would hug the surface.
  const P = (q: Sample) => { const r = Math.hypot(q.x, q.y), k = (1 + (r - 1) * 3) / r; return [q.x * k * 100, -q.y * k * 100] as const; };
  const trace = (f: Flight, to: number) => { let d = ""; for (let v = 0; v <= to; v += 30) { const [x, y] = P(sample(f, v)); d += `${d ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; } return d; };
  const [x, y] = P(s);
  return (
    <figure className="relative">
      <svg viewBox="-122 -122 244 244" className="mx-auto w-full max-w-[27rem]" role="img" aria-label={`Orbital trajectory, altitude ${s.alt.toFixed(0)} kilometres`}>
        <defs><radialGradient id="globe" cx=".32" cy=".24" r=".85"><stop offset="0" stopColor="#3b4048" /><stop offset=".5" stopColor="#15171b" /><stop offset="1" stopColor="#050506" /></radialGradient></defs>
        <circle r="100" fill="url(#globe)" stroke="#a3a6ab" strokeOpacity=".5" strokeWidth=".4" />
        {[0, 0.25, 1.4, 3.1, 4.6].map((a) => <circle key={a} cx={Math.sin(a) * 100} cy={-Math.cos(a) * 100} r="1.6" fill="#a3a6ab" />)}
        <path d={trace(out === null ? flight : nominal, 5600)} fill="none" stroke="#a3a6ab" strokeOpacity=".45" strokeWidth=".6" strokeDasharray="2 3" />
        <path d={trace(flight, t)} fill="none" stroke={out !== null ? "#e0a458" : "#eceae6"} strokeWidth="1.1" />
        {linked && <circle cx={x} cy={y} r="6" fill="none" stroke="#eceae6" strokeOpacity=".5" strokeWidth=".5" />}
        <circle cx={x} cy={y} r="2.4" fill="#fff" />
        <text y="-6" textAnchor="middle" fontSize="8" fill="#a3a6ab">Projected orbit</text>
        <text y="10" textAnchor="middle" fontSize="13" fill={flight.outcome === "orbit" ? "#eceae6" : "#e0a458"}>{flight.outcome === "orbit" ? `${flight.periapsis.toFixed(0)} × ${flight.apoapsis.toFixed(0)} km` : "Will not reach orbit"}</text>
      </svg>
      <figcaption className="soft text-center text-xs">Altitude exaggerated three times</figcaption>
    </figure>
  );
}
