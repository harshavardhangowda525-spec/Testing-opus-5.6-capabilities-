"use client";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { bodyById } from "@/lib/bodies";
import { DESTINATIONS, PROPULSION, summarize, toMarkdown, validate, VEHICLES, windowsFor, type Destination, type Plan, type Propulsion, type VehicleId } from "@/lib/mission";
import { onAction } from "@/lib/routes";
import { useSaved } from "@/state/store";
import Magnetic from "./Magnetic";

const STEPS: { name: string; ask: string; fields: (keyof Plan)[] }[] = [
  { name: "Destination", ask: "Where to?", fields: [] },
  { name: "Spacecraft", ask: "In what?", fields: [] },
  { name: "Propulsion", ask: "How hard do you push?", fields: [] },
  { name: "Manifest", ask: "Who and what?", fields: ["payloadT", "crew"] },
  { name: "Schedule", ask: "When, and for how long?", fields: ["launch", "durationDays"] },
  { name: "Summary", ask: "", fields: [] },
];

const World = ({ id, className }: { id: Destination; className: string }) => {
  const [a, b, c] = bodyById(id).colors;
  return <motion.span layoutId={`world-${id}`} aria-hidden className={`block shrink-0 rounded-full ${className}`} style={{ background: `radial-gradient(circle at 28% 26%, ${c}, ${b} 34%, ${a} 60%, #000 88%)` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />;
};

export default function Planner() {
  const { plan, setPlan, resetPlan } = useSaved();
  const [step, setStep] = useState(0), [now, setNow] = useState(0), [show, setShow] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setNow(Date.now()); }, []);
  useEffect(() => onAction((a) => { if (a === "reset") { resetPlan(); setStep(0); } }), [resetPlan]);
  const windows = useMemo(() => (now ? windowsFor(plan.destination, now) : []), [plan.destination, now]);
  // First visit: propose the earliest real alignment instead of an empty date.
  useEffect(() => { if (!plan.launch && windows[0]) setPlan({ launch: windows[0].iso }); }, [plan.destination, windows, setPlan]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = useMemo(() => (now ? validate(plan, now) : {}), [plan, now]);
  const blocked = STEPS[step].fields.some((f) => errors[f]), firstBad = STEPS.findIndex((s) => s.fields.some((f) => errors[f]));
  const go = (n: number) => {
    // Forward moves stop at the first step that needs attention; back is always open.
    const to = n > step && firstBad !== -1 && firstBad < n ? firstBad : n;
    setShow(to === firstBad && to !== n);
    setStep(to);
    requestAnimationFrame(() => head.current?.focus({ preventScroll: true }));
  };
  const s = summarize(plan);
  const num = (v: string) => (v === "" ? NaN : Number(v));
  const save = () => {
    const url = URL.createObjectURL(new Blob([toMarkdown(plan)], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `aether-${plan.destination}-mission.md` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const err = (f: keyof Plan) => (errors[f] ? <p id={`${f}-e`} role={show ? "alert" : undefined} className="mt-2 text-caution">{errors[f]}</p> : null);
  const field = (f: "payloadT" | "crew" | "durationDays", label: string, unit: string, step2: number) => (
    <div>
      <label htmlFor={f} className="soft">{label}</label>
      <div className="flex items-baseline gap-3"><input id={f} type="number" inputMode="decimal" step={step2} min={0} className="field !text-4xl md:!text-6xl" value={Number.isNaN(plan[f]) || plan[f] === null ? "" : plan[f]} aria-invalid={Boolean(errors[f])} aria-describedby={errors[f] ? `${f}-e` : undefined} onChange={(e) => setPlan({ [f]: num(e.target.value) })} /><span className="soft">{unit}</span></div>
      {err(f)}
    </div>
  );
  return (
    <main className="flex min-h-svh flex-col px-5 pb-28 pt-6 md:px-10 md:pb-10 md:pt-28">
      <ol className="-mx-5 flex gap-6 overflow-x-auto px-5 md:mx-0 md:px-0" aria-label="Steps">
        {STEPS.map((x, i) => <li key={x.name}><button aria-current={i === step ? "step" : undefined} onClick={() => go(i)} className="relative min-h-11 whitespace-nowrap text-silver transition-colors hover:text-platinum aria-[current]:text-platinum">{x.name}{i === step && <motion.span layoutId="step" className="absolute inset-x-0 bottom-1.5 h-px bg-platinum" />}</button></li>)}
      </ol>
      <div className="flex flex-1 flex-col justify-center py-8">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.section key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
            {step < 5 && <h1 ref={head} tabIndex={-1} className="display mb-8 text-[clamp(2.8rem,7.5vw,7.5rem)] outline-none md:mb-12">{STEPS[step].ask}</h1>}
            {step === 0 && (
              <Radio name="destination" value={plan.destination} className="grid gap-x-8 md:grid-cols-4" options={(Object.keys(DESTINATIONS) as Destination[]).map((id) => ({ id, name: DESTINATIONS[id].name, line: DESTINATIONS[id].line, art: <World id={id} className="size-14 md:size-28" /> }))}
                onChange={(destination) => { const w = windowsFor(destination, Date.now())[0]; const next = { ...plan, destination, launch: w?.iso ?? "" }; setPlan({ destination, launch: next.launch, durationDays: Math.max(summarize(next).minDuration + (destination === "moon" ? 12 : 60), 14) }); }} />
            )}
            {step === 1 && <Radio name="vehicle" value={plan.vehicle} className="grid gap-x-8 md:grid-cols-3" onChange={(vehicle) => setPlan({ vehicle })} options={(["tern", "meridian", "atlas"] as VehicleId[]).map((id) => ({ id, name: VEHICLES[id].name, line: `${VEHICLES[id].line}. ${VEHICLES[id].maxPayload} t, ${VEHICLES[id].maxCrew} crew.` }))} />}
            {step === 2 && <Radio name="propulsion" value={plan.propulsion} className="grid gap-x-8 md:grid-cols-3" onChange={(propulsion) => setPlan({ propulsion })} options={(Object.keys(PROPULSION) as Propulsion[]).map((id) => ({ id, name: PROPULSION[id].name, line: `${PROPULSION[id].line}. ${PROPULSION[id].thrust}, ${PROPULSION[id].isp.toLocaleString("en")} s.` }))} />}
            {step === 3 && <div className="grid max-w-4xl gap-10 md:grid-cols-2">{field("payloadT", `Payload, up to ${VEHICLES[plan.vehicle].maxPayload} t`, "tonnes", 0.5)}{field("crew", `Crew, up to ${VEHICLES[plan.vehicle].maxCrew}`, "people", 1)}</div>}
            {step === 4 && (
              <div className="grid max-w-5xl gap-10 md:grid-cols-2">
                <div>
                  <label htmlFor="launch" className="soft">Departure date</label>
                  <input id="launch" type="date" className="field !text-2xl md:!text-4xl" value={plan.launch} aria-invalid={Boolean(errors.launch)} aria-describedby={errors.launch ? "launch-e" : undefined} onChange={(e) => setPlan({ launch: e.target.value })} />
                  {err("launch")}
                  <p className="soft mb-2 mt-5 text-sm">{plan.destination === "moon" ? "Upcoming opportunities" : "Dates when the planets align for a minimum-energy transfer"}</p>
                  <div className="flex flex-wrap gap-2">{windows.map((w) => <button key={w.iso} aria-pressed={plan.launch === w.iso} className="btn btn-line num aria-pressed:bg-platinum aria-pressed:text-black" onClick={() => setPlan({ launch: w.iso })}>{new Date(w.date).toLocaleDateString("en-GB", { month: "short", year: "numeric", ...(plan.destination === "moon" ? { day: "numeric" } : {}), timeZone: "UTC" })}</button>)}</div>
                </div>
                {field("durationDays", `Total duration, at least ${s.minDuration} days`, "days", 1)}
              </div>
            )}
            {step === 5 && (
              <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
                <div>
                  <World id={plan.destination} className="mb-6 size-32 md:size-72" />
                  <h1 ref={head} tabIndex={-1} className="display text-[clamp(3rem,7vw,7rem)] outline-none">{DESTINATIONS[plan.destination].name}</h1>
                  <p className="mt-3 text-lg">{VEHICLES[plan.vehicle].name}, {PROPULSION[plan.propulsion].name.toLowerCase()}, {plan.crew} crew</p>
                </div>
                <div>
                  <dl>
                    {([["Transit, one way", `${s.transitDays.toFixed(0)} days`, 4], ["Arrival", s.arrival ?? "", 4], ["At destination", `${s.surfaceDays.toFixed(0)} days`, 4], ["Payload used", `${Math.round(s.utilization * 100)}%, with ${s.suppliesT.toFixed(1)} t supplies`, 3], ["Propellant", `${s.propellantT.toFixed(0)} t, ${s.refuels === 0 ? "no refuelling" : `${s.refuels} refuelling${s.refuels > 1 ? "s" : ""}`}`, 2], ["Power", `${s.powerKw} kW`, 3], ["Complexity", `${s.complexityLabel}, ${s.complexity} of 100`, 0]] as [string, string, number][]).map(([k, v, edit], i) => (
                      <motion.div key={k} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05 }} className="flex items-center gap-4 border-t border-line py-2.5"><dt className="soft w-32 shrink-0 text-sm md:w-44 md:text-base">{k}</dt><dd className="num flex-1 text-lg md:text-xl">{v}</dd><dd><button className="min-h-9 px-2 text-sm text-silver underline underline-offset-4 hover:text-platinum" aria-label={`Edit ${STEPS[edit].name.toLowerCase()} (${k})`} onClick={() => go(edit)}>Edit</button></dd></motion.div>
                    ))}
                  </dl>
                  <div className="mt-6 flex flex-wrap gap-3"><Magnetic><button className="btn btn-solid" onClick={save}>Download summary</button></Magnetic><Link href="/control" className="btn btn-line">Fly the launch</Link></div>
                </div>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {step > 0 && <button className="btn btn-line" onClick={() => go(step - 1)}>Back</button>}
        {step < 5 && <Magnetic><button className="btn btn-solid" disabled={blocked} onClick={() => go(step + 1)}>{step === 4 ? "See summary" : "Continue"}</button></Magnetic>}
        <p className="soft ml-auto max-w-[46ch] text-xs max-md:w-full">All figures are illustrative, from a simplified model. This is not operational aerospace guidance. Your choices are saved on this device.</p>
      </div>
    </main>
  );
}

function Radio<T extends string>({ name, value, options, onChange, className }: { name: string; value: T; options: { id: T; name: string; line: string; art?: React.ReactNode }[]; onChange: (v: T) => void; className: string }) {
  return (
    <fieldset><legend className="sr-only">{name}</legend>
      <div className={className}>
        {options.map((o) => (
          <label key={o.id} className="group relative flex cursor-pointer items-center gap-5 border-t border-line py-5 opacity-75 transition-opacity duration-500 has-checked:opacity-100 has-focus-visible:outline-2 has-focus-visible:outline-platinum hover:opacity-90 md:block">
            <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} className="absolute opacity-0" />
            {value === o.id && <motion.span layoutId={`pick-${name}`} className="absolute inset-x-0 -top-px h-0.5 bg-platinum" />}
            {o.art}
            <span className="block md:mt-5"><span className="block text-2xl font-medium md:text-3xl" style={{ fontStretch: "112%" }}>{o.name}</span><span className="mt-1 block text-platinum/85">{o.line}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
