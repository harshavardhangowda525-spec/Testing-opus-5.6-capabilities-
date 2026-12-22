import { DAY_MS, launchWindows } from "./bodies.ts";

export type Destination = "moon" | "mars" | "jupiter" | "saturn";
export type VehicleId = "meridian" | "tern" | "atlas";
export type Propulsion = "chemical" | "nuclear" | "ion";

export interface Plan {
  destination: Destination;
  vehicle: VehicleId;
  propulsion: Propulsion;
  payloadT: number;
  crew: number;
  launch: string;
  durationDays: number;
}

export const DESTINATIONS: Record<Destination, { name: string; line: string; dv: number; synodic: number }> = {
  moon: { name: "Moon", line: "Three days. Polar ice, permanent light.", dv: 4.1, synodic: 14 },
  mars: { name: "Mars", line: "Eight months. A town, eventually.", dv: 5.7, synodic: 780 },
  jupiter: { name: "Jupiter", line: "Two and a half years. Ice over oceans.", dv: 9.2, synodic: 399 },
  saturn: { name: "Saturn", line: "Six years. Methane rain on Titan.", dv: 10.4, synodic: 378 },
};
export const VEHICLES: Record<VehicleId, { name: string; line: string; dryT: number; maxPayload: number; maxCrew: number; tankT: number }> = {
  tern: { name: "Tern", line: "Fast courier", dryT: 18, maxPayload: 12, maxCrew: 4, tankT: 160 },
  meridian: { name: "Meridian", line: "Crewed transport", dryT: 42, maxPayload: 40, maxCrew: 12, tankT: 420 },
  atlas: { name: "Halyard", line: "Heavy freighter", dryT: 95, maxPayload: 160, maxCrew: 6, tankT: 1100 },
};
export const PROPULSION: Record<Propulsion, { name: string; line: string; isp: number; speed: number; dvFactor: number; thrust: string; fuel: string }> = {
  chemical: { name: "Methalox", line: "High thrust, thirsty", isp: 380, speed: 1, dvFactor: 1, thrust: "2,400 kN", fuel: "Methane and oxygen" },
  nuclear: { name: "Nuclear thermal", line: "Twice the efficiency", isp: 900, speed: 0.72, dvFactor: 1.12, thrust: "330 kN", fuel: "Hydrogen" },
  ion: { name: "Ion", line: "Whisper thrust, for years", isp: 3200, speed: 1.55, dvFactor: 1.8, thrust: "5.4 N", fuel: "Xenon" },
};

export const DEFAULT_PLAN: Plan = { destination: "mars", vehicle: "meridian", propulsion: "nuclear", payloadT: 18, crew: 6, launch: "", durationDays: 900 };

export interface Summary {
  transitDays: number;
  minDuration: number;
  surfaceDays: number;
  arrival: string | null;
  propellantT: number;
  refuels: number;
  utilization: number;
  suppliesT: number;
  powerKw: number;
  complexity: number;
  complexityLabel: string;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const windowsFor = (d: Destination, now: number) => launchWindows(d, now).map((w) => ({ ...w, iso: iso(w.date) }));

export function summarize(p: Plan): Summary {
  const d = DESTINATIONS[p.destination], v = VEHICLES[p.vehicle], e = PROPULSION[p.propulsion];
  const base = p.destination === "moon" ? 3.2 : launchWindows(p.destination, Date.UTC(2027, 0, 1), 1)[0].transferDays;
  const transitDays = base * (p.destination === "moon" && p.propulsion === "ion" ? 40 : e.speed);
  // Short stays wait only for a favourable return; long ones wait a full alignment.
  const minDuration = Math.ceil(transitDays * 2 + (p.destination === "moon" ? 2 : Math.min(480, d.synodic * 0.6)));
  // 5 kg per person-day before recycling, 85% closed-loop recovery.
  const suppliesT = (p.crew * p.durationDays * 5 * 0.15) / 1000;
  const burnout = v.dryT + p.payloadT + suppliesT;
  const propellantT = burnout * (Math.exp((d.dv * e.dvFactor * 1000) / (e.isp * 9.80665)) - 1);
  const refuels = Math.max(0, Math.ceil(propellantT / v.tankT) - 1);
  const utilization = (p.payloadT + suppliesT) / v.maxPayload;
  const powerKw = 20 + p.crew * 6 + (p.propulsion === "ion" ? 380 : 0);
  const complexity = Math.min(100, Math.round(d.dv * 4 + p.crew * 1.6 + Math.log2(1 + p.durationDays / 30) * 5 + refuels * 4 + (p.propulsion === "chemical" ? 0 : 7)));
  const t = Date.parse(p.launch);
  return {
    transitDays, minDuration, surfaceDays: Math.max(0, p.durationDays - transitDays * 2),
    arrival: Number.isNaN(t) ? null : iso(t + transitDays * DAY_MS),
    propellantT, refuels, utilization, suppliesT, powerKw, complexity,
    complexityLabel: complexity < 35 ? "Routine" : complexity < 60 ? "Demanding" : complexity < 80 ? "Severe" : "Unprecedented",
  };
}

export type Errors = Partial<Record<keyof Plan, string>>;

export function validate(p: Plan, now: number): Errors {
  const e: Errors = {}, v = VEHICLES[p.vehicle], s = summarize(p);
  if (!Number.isFinite(p.payloadT) || p.payloadT < 0) e.payloadT = "Enter a payload mass of zero or more.";
  else if (p.payloadT > v.maxPayload) e.payloadT = `${v.name} carries up to ${v.maxPayload} t. Reduce the payload or choose a larger spacecraft.`;
  else if (s.utilization > 1) e.payloadT = `With ${s.suppliesT.toFixed(1)} t of crew supplies this exceeds ${v.maxPayload} t. Reduce payload, crew or duration.`;
  if (!Number.isInteger(p.crew) || p.crew < 0) e.crew = "Enter a whole number of crew.";
  else if (p.crew > v.maxCrew) e.crew = `${v.name} seats up to ${v.maxCrew}.`;
  const t = Date.parse(p.launch);
  if (Number.isNaN(t)) e.launch = "Choose a departure date.";
  else if (t < now) e.launch = "Departure must be in the future.";
  if (!Number.isFinite(p.durationDays) || p.durationDays < s.minDuration) e.durationDays = `The round trip needs at least ${s.minDuration} days with this propulsion.`;
  else if (p.durationDays > 7300) e.durationDays = "Keep the mission under 7,300 days.";
  return e;
}

export function toMarkdown(p: Plan): string {
  const s = summarize(p), d = DESTINATIONS[p.destination], v = VEHICLES[p.vehicle], e = PROPULSION[p.propulsion];
  return `# AETHER mission summary: ${d.name}

> Illustrative figures from a simplified model. Not operational aerospace guidance.

| Configuration | |
|---|---|
| Destination | ${d.name} |
| Spacecraft | ${v.name} |
| Propulsion | ${e.name} (${e.isp} s specific impulse) |
| Payload | ${p.payloadT} t |
| Crew | ${p.crew} |
| Departure | ${p.launch} |
| Duration | ${p.durationDays} days |

| Estimate | |
|---|---|
| Transit, one way | ${s.transitDays.toFixed(0)} days |
| Arrival | ${s.arrival ?? "not set"} |
| Time at destination | ${s.surfaceDays.toFixed(0)} days |
| Payload utilization | ${(s.utilization * 100).toFixed(0)}% including supplies |
| Propellant | ${s.propellantT.toFixed(0)} t (${s.refuels} orbital refuellings) |
| Crew supplies | ${s.suppliesT.toFixed(1)} t |
| Power | ${s.powerKw} kW |
| Complexity | ${s.complexity}/100, ${s.complexityLabel.toLowerCase()} |
`;
}
