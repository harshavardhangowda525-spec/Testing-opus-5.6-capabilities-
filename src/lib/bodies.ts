/** Physical values are published measurements (NASA planetary fact sheets, J2000 mean elements). */
export type BodyId = "sun" | "mercury" | "venus" | "earth" | "moon" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune";

export interface Body {
  id: BodyId;
  name: string;
  /** a [AU], e, i, L (mean longitude), ϖ (longitude of perihelion), Ω [deg], n [deg/century] */
  el?: [a: number, e: number, i: number, L: number, w: number, O: number, n: number];
  radiusKm: number;
  gravity: number;
  dayHours: number;
  periodDays: number;
  tempC: string;
  /** Radius in scene units: illustrative, never to scale with distance. */
  show: number;
  kind: number;
  colors: [string, string, string];
  note: string;
}

export const BODIES: Body[] = [
  { id: "sun", name: "Sun", radiusKm: 695700, gravity: 274, dayHours: 609, periodDays: 0, tempC: "5,500 surface", show: 1.9, kind: 9, colors: ["#fff3d6", "#ffce85", "#ff9d47"], note: "Every AETHER trajectory is a negotiation with this one mass." },
  { id: "mercury", name: "Mercury", el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 149472.67411175], radiusKm: 2439.7, gravity: 3.7, dayHours: 4222.6, periodDays: 87.97, tempC: "−173 to 427", show: 0.26, kind: 1, colors: ["#4b4640", "#8d857b", "#c0b7aa"], note: "Hard to reach: arriving costs more energy than leaving the solar system." },
  { id: "venus", name: "Venus", el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 58517.81538729], radiusKm: 6051.8, gravity: 8.87, dayHours: 2802, periodDays: 224.7, tempC: "464 mean", show: 0.46, kind: 3, colors: ["#a5834f", "#d8bd8a", "#f1e2bf"], note: "Used for gravity assists. Surface landers survive for hours, not years." },
  { id: "earth", name: "Earth", el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 35999.37244981], radiusKm: 6371, gravity: 9.81, dayHours: 24, periodDays: 365.26, tempC: "15 mean", show: 0.5, kind: 0, colors: ["#0b2a4a", "#4c6638", "#b9a57c"], note: "Origin of every departure and the reference frame for every clock." },
  { id: "moon", name: "Moon", radiusKm: 1737.4, gravity: 1.62, dayHours: 708.7, periodDays: 27.32, tempC: "−173 to 127", show: 0.15, kind: 1, colors: ["#3f3e3d", "#807e7a", "#bdbab4"], note: "Three days out. Polar ice makes it a refuelling stop, not a destination." },
  { id: "mars", name: "Mars", el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499], radiusKm: 3389.5, gravity: 3.71, dayHours: 24.7, periodDays: 686.98, tempC: "−65 mean", show: 0.34, kind: 2, colors: ["#5c2b18", "#a9552f", "#dca377"], note: "A departure window opens roughly every 26 months." },
  { id: "jupiter", name: "Jupiter", el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775], radiusKm: 69911, gravity: 24.79, dayHours: 9.9, periodDays: 4332.6, tempC: "−110 at 1 bar", show: 1.15, kind: 3, colors: ["#7d5a41", "#c9a27c", "#eee0cc"], note: "The strongest gravity assist available, inside the harshest radiation." },
  { id: "saturn", name: "Saturn", el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201], radiusKm: 58232, gravity: 10.44, dayHours: 10.7, periodDays: 10759, tempC: "−140 at 1 bar", show: 0.95, kind: 3, colors: ["#8f7850", "#cdb685", "#efe2bd"], note: "Sunlight here is a hundredth of ours. Solar arrays give way to fission." },
  { id: "uranus", name: "Uranus", el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, 428.48202785], radiusKm: 25362, gravity: 8.87, dayHours: 17.2, periodDays: 30685, tempC: "−195 at 1 bar", show: 0.7, kind: 4, colors: ["#6fa3ad", "#a4ced3", "#cfe8e8"], note: "Visited once, for a few hours, in 1986." },
  { id: "neptune", name: "Neptune", el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 218.45945325], radiusKm: 24622, gravity: 11.15, dayHours: 16.1, periodDays: 60189, tempC: "−200 at 1 bar", show: 0.68, kind: 4, colors: ["#274a86", "#4f7cc0", "#9dbde4"], note: "Four light-hours away. Nothing here can be flown by hand." },
];

export const bodyById = (id: BodyId): Body => BODIES.find((b) => b.id === id)!;

export const AU_KM = 149597870.7;
export const C_KMS = 299792.458;
const RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);
export const DAY_MS = 86400000;

/** Heliocentric ecliptic position in AU from mean Keplerian elements. */
export function heliocentric(body: Body, ms: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  if (body.id === "moon") {
    heliocentric(bodyById("earth"), ms, out);
    const d = (ms - J2000) / DAY_MS;
    const l = (218.316 + 13.176396 * d) * RAD;
    const r = 384400 / AU_KM;
    out[0] += Math.cos(l) * r;
    out[1] += Math.sin(l) * r;
    return out;
  }
  if (!body.el) {
    out[0] = out[1] = out[2] = 0;
    return out;
  }
  const [a, e, i, L, w, O, n] = body.el;
  const T = (ms - J2000) / (DAY_MS * 36525);
  const M = ((((L + n * T - w) % 360) + 540) % 360 - 180) * RAD;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return orient(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), i, w, O, out);
}

function orient(x: number, y: number, i: number, w: number, O: number, out: [number, number, number]) {
  const arg = (w - O) * RAD, o = O * RAD, inc = i * RAD;
  const ca = Math.cos(arg), sa = Math.sin(arg), co = Math.cos(o), so = Math.sin(o), ci = Math.cos(inc), si = Math.sin(inc);
  out[0] = (ca * co - sa * so * ci) * x + (-sa * co - ca * so * ci) * y;
  out[1] = (ca * so + sa * co * ci) * x + (-sa * so + ca * co * ci) * y;
  out[2] = sa * si * x + ca * si * y;
  return out;
}

/** Points along the full orbit ellipse, in AU. */
export function orbitPath(body: Body, n = 256): [number, number, number][] {
  if (!body.el) return [];
  const [a, e, i, , w, O] = body.el;
  return Array.from({ length: n + 1 }, (_, k) => {
    const E = (k / n) * Math.PI * 2;
    return orient(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), i, w, O, [0, 0, 0]);
  });
}

export function distanceKm(a: Body, b: Body, ms: number): number {
  const p = heliocentric(a, ms), q = heliocentric(b, ms);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * AU_KM;
}

export const lightSeconds = (km: number) => km / C_KMS;

export function formatDuration(s: number): string {
  if (s < 60) return `${s.toFixed(1)} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
}

/**
 * Next Hohmann departure dates: scan for the day the target leads (or trails)
 * the origin by the transfer phase angle.
 */
export function launchWindows(target: BodyId, from: number, count = 4): { date: number; transferDays: number }[] {
  if (target === "moon") {
    return Array.from({ length: count }, (_, k) => ({ date: from + (14 + k * 14.77) * DAY_MS, transferDays: 3.2 }));
  }
  const t = bodyById(target), e = bodyById("earth");
  const a2 = t.el![0];
  const transferDays = 0.5 * Math.pow((1 + a2) / 2, 1.5) * 365.25;
  const needed = Math.PI * (1 - Math.pow((1 + a2) / (2 * a2), 1.5));
  const err = (ms: number) => {
    const p = heliocentric(e, ms), q = heliocentric(t, ms);
    const d = Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0]) - needed;
    return Math.atan2(Math.sin(d), Math.cos(d));
  };
  const out: { date: number; transferDays: number }[] = [];
  let prev = err(from + 7 * DAY_MS);
  for (let day = 9; day < 366 * 12 && out.length < count; day += 2) {
    const ms = from + day * DAY_MS, cur = err(ms);
    if (prev * cur <= 0 && Math.abs(cur - prev) < 1) out.push({ date: ms, transferDays });
    prev = cur;
  }
  return out;
}
