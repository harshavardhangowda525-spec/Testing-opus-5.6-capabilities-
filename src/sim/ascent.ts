/**
 * Deterministic two-stage ascent, integrated in a planar Earth-centred frame.
 * The complete flight is solved up front, so every panel samples one shared
 * record. Pausing, scrubbing and rewinding are therefore exact.
 */
export interface AscentParams {
  payloadT: number;
  /** Seconds after liftoff at which one engine is lost; null for nominal. */
  engineOutAt: number | null;
}

export type EventKind = "nominal" | "caution";
export interface FlightEvent { t: number; label: string; detail: string; kind: EventKind }

export const CH = ["alt", "vel", "vr", "acc", "q", "s1", "s2", "thrust", "x", "y", "range", "mass"] as const;
export type Channel = (typeof CH)[number];
export type Sample = Record<Channel, number>;

export interface Flight {
  dt: number;
  t0: number;
  n: number;
  data: Float32Array;
  events: FlightEvent[];
  outcome: "orbit" | "suborbital";
  params: AscentParams;
  apoapsis: number;
  periapsis: number;
}

const MU = 3.986004418e14;
export const RE = 6371000;
const G0 = 9.80665;
const S1 = { prop: 395000, dry: 25000, thrust: 7.6e6, isp: 300, engines: 9 };
const S2 = { prop: 100000, dry: 5500, thrust: 0.98e6, isp: 350 };
export const TARGET_ALT = 210000;
export const T_START = -20;
export const T_END = 6000;

export function density(alt: number): number {
  return alt > 140000 ? 0 : 1.225 * Math.exp(-alt / 7900);
}

export function solveAscent(params: AscentParams): Flight {
  const h = 0.25, dt = 2;
  const n = Math.floor((T_END - T_START) / dt) + 1;
  const data = new Float32Array(n * CH.length);
  const events: FlightEvent[] = [];
  const log = (t: number, label: string, detail: string, kind: EventKind = "nominal") => events.push({ t, label, detail, kind });

  const payload = params.payloadT * 1000;
  let x = 0, y = RE, vx = 0, vy = 0;
  let p1 = S1.prop, p2 = S2.prop, stage = 1, sepT = 0, cut = false, crashed = false;
  let fairing = 1900, maxQ = 0, maxQT = 0, qLogged = false, karman = false, range = 0, seco = 0;
  log(-20, "Terminal count", "Guidance on internal power");
  log(-3, "Ignition sequence", "Nine first-stage engines to full thrust");
  log(0, "Liftoff", "Vehicle has cleared the pad");

  let row = 0;
  for (let k = 0; row < n; k++) {
    const t = T_START + k * h;
    const r = Math.hypot(x, y), alt = r - RE;
    const ux = x / r, uy = y / r, tx = uy, ty = -ux; // radial and downrange
    const vr = vx * ux + vy * uy, vt = vx * tx + vy * ty, v = Math.hypot(vx, vy);
    const g = MU / (r * r);
    const rho = density(alt), q = 0.5 * rho * v * v;
    const mass = payload + fairing + (stage === 1 ? S1.dry + p1 : 0) + S2.dry + p2;

    let thrust = 0, dr = 1, dtg = 0;
    if (t >= 0 && !cut && !crashed) {
      if (stage === 1) {
        const out = params.engineOutAt !== null && t >= params.engineOutAt;
        const throttle = q > 30000 ? 0.8 : 1;
        thrust = p1 > 0 ? S1.thrust * throttle * (out ? (S1.engines - 1) / S1.engines : 1) : 0;
        const accLimit = 4 * G0 * mass;
        thrust = Math.min(thrust, accLimit);
        const pitch = t < 12 ? 90 : Math.max(24, 90 - 66 * Math.pow(Math.min(1, (t - 12) / 140), 0.72));
        dr = Math.sin((pitch * Math.PI) / 180);
        dtg = Math.cos((pitch * Math.PI) / 180);
        p1 = Math.max(0, p1 - (thrust / (S1.isp * G0)) * h);
        if (p1 === 0) {
          stage = 2; sepT = t;
          log(t, "Stage separation", `${(alt / 1000).toFixed(0)} km, ${(v / 1000).toFixed(2)} km/s`);
        }
      } else if (t > sepT + 6 && p2 > 0) {
        if (thrust === 0 && !events.some((e) => e.label === "Second-stage ignition")) log(t, "Second-stage ignition", "Single vacuum engine, closed-loop guidance");
        thrust = Math.min(S2.thrust, 4 * G0 * mass);
        const aT = thrust / mass;
        const want = g - (vt * vt) / r + 0.00006 * (TARGET_ALT - alt) - 0.0165 * vr;
        dr = Math.max(-0.35, Math.min(0.85, want / aT));
        dtg = Math.sqrt(1 - dr * dr);
        p2 = Math.max(0, p2 - (thrust / (S2.isp * G0)) * h);
        if (vt >= Math.sqrt(MU / r) || p2 === 0) {
          cut = true; seco = t;
          if (p2 === 0 && vt < Math.sqrt(MU / r) - 30) log(t, "Propellant depletion", "Second stage empty before orbital velocity", "caution");
          else log(t, "Engine cutoff", `${(vt / 1000).toFixed(2)} km/s, ${(alt / 1000).toFixed(0)} km`);
        }
      }
    }
    if (params.engineOutAt !== null && Math.abs(t - params.engineOutAt) < h / 2 && t < (sepT || 1e9)) log(t, "Engine 5 shutdown", "Eight engines remain, burn extended", "caution");
    if (q > maxQ) { maxQ = q; maxQT = t; } else if (!qLogged && t > 30 && q < maxQ * 0.97) { qLogged = true; log(maxQT, "Maximum dynamic pressure", `${(maxQ / 1000).toFixed(1)} kPa`); }
    if (!karman && alt > 100000) { karman = true; log(t, "Kármán line", "Passing 100 km"); }
    if (fairing > 0 && alt > 115000 && stage === 2) { fairing = 0; log(t, "Fairing jettison", "Aerothermal load is negligible"); }

    const drag = q * 0.3 * 21;
    const ax = -g * ux + (thrust / mass) * (dr * ux + dtg * tx) - (v > 0.1 ? (drag / mass) * (vx / v) : 0);
    const ay = -g * uy + (thrust / mass) * (dr * uy + dtg * ty) - (v > 0.1 ? (drag / mass) * (vy / v) : 0);

    if (k % Math.round(dt / h) === 0) {
      const felt = t < 0 || crashed ? 1 : Math.hypot(ax + g * ux, ay + g * uy) / G0;
      data.set([alt / 1000, v / 1000, vr / 1000, felt, q / 1000, p1 / S1.prop, p2 / S2.prop, thrust / 1e6, x / RE, y / RE, range / 1000, mass / 1000], row * CH.length);
      row++;
    }
    if (t >= 0 && !crashed) {
      vx += ax * h; vy += ay * h; x += vx * h; y += vy * h;
      range += (vt / r) * RE * h;
      if (Math.hypot(x, y) < RE && t > 20) {
        crashed = true; vx = vy = 0;
        log(t, "Loss of signal", "Vehicle re-entered downrange", "caution");
      }
    }
  }

  // Orbital elements at cutoff
  const i = Math.min(n - 1, Math.ceil((seco - T_START) / dt) + 1) * CH.length;
  const rr = Math.hypot(data[i + 8], data[i + 9]) * RE;
  const vv = data[i + 1] * 1000, vrr = data[i + 2] * 1000;
  const E = (vv * vv) / 2 - MU / rr, hh = rr * Math.sqrt(Math.max(0, vv * vv - vrr * vrr));
  const a = -MU / (2 * E), e = Math.sqrt(Math.max(0, 1 + (2 * E * hh * hh) / (MU * MU)));
  const apoapsis = (a * (1 + e) - RE) / 1000, periapsis = (a * (1 - e) - RE) / 1000;
  const outcome = periapsis > 120 ? "orbit" : "suborbital";
  if (outcome === "orbit") {
    log(seco + 40, "Orbit confirmed", `${periapsis.toFixed(0)} × ${apoapsis.toFixed(0)} km`);
    log(seco + 300, "Payload deployment", "Separation springs released");
  }
  events.sort((p, q2) => p.t - q2.t);
  return { dt, t0: T_START, n, data, events, outcome, params, apoapsis, periapsis };
}

/** Linear interpolation of every channel at mission time t. */
export function sample(f: Flight, t: number, out: Sample = {} as Sample): Sample {
  const u = Math.max(0, Math.min(f.n - 1.0001, (t - f.t0) / f.dt));
  const i = Math.floor(u), k = u - i, w = CH.length;
  for (let c = 0; c < w; c++) out[CH[c]] = f.data[i * w + c] * (1 - k) + f.data[(i + 1) * w + c] * k;
  return out;
}

/** Ground-station geometry: three stations spaced around the orbital plane. */
export function comms(s: Sample): { station: string; elevation: number; linked: boolean; delayMs: number } {
  const ang = Math.atan2(s.x, s.y);
  const stations: [string, number][] = [["Cape", 0], ["Bermuda", 0.25], ["Ascension", 1.4], ["Perth", 3.1], ["Hawaii", 4.6]];
  let best = { station: "None", elevation: -90, linked: false, delayMs: 0 };
  const r = Math.hypot(s.x, s.y);
  for (const [station, a] of stations) {
    const d = Math.atan2(Math.sin(ang - a), Math.cos(ang - a));
    const elevation = Math.abs(d) < 1e-4 ? 90 : (Math.atan2(r * Math.cos(d) - 1, Math.abs(r * Math.sin(d))) * 180) / Math.PI;
    if (elevation > best.elevation) {
      const slant = Math.sqrt(r * r + 1 - 2 * r * Math.cos(d)) * 6371;
      best = { station, elevation, linked: elevation > 0, delayMs: (slant / 299792.458) * 1000 };
    }
  }
  return best;
}
