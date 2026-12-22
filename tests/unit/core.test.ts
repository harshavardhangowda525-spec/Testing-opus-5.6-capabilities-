import { test } from "node:test";
import assert from "node:assert/strict";
import { solveAscent, sample, comms } from "../../src/sim/ascent.ts";
import { bodyById, distanceKm, heliocentric, launchWindows } from "../../src/lib/bodies.ts";
import { DEFAULT_PLAN, summarize, validate } from "../../src/lib/mission.ts";

const now = Date.UTC(2026, 11, 22);

test("nominal ascent reaches a stable orbit", () => {
  const f = solveAscent({ payloadT: 15, engineOutAt: null });
  console.log(f.outcome, f.periapsis | 0, f.apoapsis | 0, f.events.map((e) => `${e.t}:${e.label}`).join(" | "));
  assert.equal(f.outcome, "orbit");
  assert.ok(sample(f, 5000).alt > 150);
});
test("losing an engine changes the flight", () => {
  const a = solveAscent({ payloadT: 15, engineOutAt: null }), b = solveAscent({ payloadT: 15, engineOutAt: 60 });
  console.log(b.outcome, b.periapsis | 0, b.apoapsis | 0);
  assert.ok(Math.abs(sample(a, 150).alt - sample(b, 150).alt) > 1);
  assert.ok(solveAscent({ payloadT: 40, engineOutAt: 20 }).outcome === "suborbital");
});
test("simulation is deterministic, so scrubbing is exact", () => {
  const p = { payloadT: 12, engineOutAt: null };
  assert.deepEqual(solveAscent(p).data, solveAscent(p).data);
});
test("fuel never increases", () => {
  const f = solveAscent({ payloadT: 15, engineOutAt: null });
  let last = 2;
  for (let t = -20; t < 1000; t += 2) { const s = sample(f, t); const x = s.s1 + s.s2; assert.ok(x <= last + 1e-6); last = x; }
});
test("ground station is overhead on the pad", () => assert.ok(comms(sample(solveAscent({ payloadT: 1, engineOutAt: null }), -5)).linked));
test("ephemeris: Earth near 1 AU, Mars distance plausible", () => {
  assert.ok(Math.abs(Math.hypot(...heliocentric(bodyById("earth"), now)) - 0.984) < 0.003);
  const d = distanceKm(bodyById("earth"), bodyById("mars"), now) / 1e6;
  assert.ok(d > 54 && d < 402);
});
test("Mars windows recur about every 26 months", () => {
  const w = launchWindows("mars", now, 3);
  console.log(w.map((x) => new Date(x.date).toISOString().slice(0, 10)));
  const gap = (w[1].date - w[0].date) / 86400000;
  assert.ok(gap > 690 && gap < 860, String(gap));
});
test("planner validates capacity, dates and duration", () => {
  const ok = { ...DEFAULT_PLAN, launch: "2028-12-01" };
  assert.deepEqual(validate(ok, now), {});
  assert.ok(validate({ ...ok, payloadT: 400 }, now).payloadT);
  assert.ok(validate({ ...ok, launch: "2020-01-01" }, now).launch);
  assert.ok(validate({ ...ok, durationDays: 10 }, now).durationDays);
  assert.ok(summarize({ ...ok, propulsion: "chemical" }).propellantT > summarize(ok).propellantT);
});
