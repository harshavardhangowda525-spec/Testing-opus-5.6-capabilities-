// Browser checks against a running server: BASE=http://localhost:3000 npm run test:e2e
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.BASE ?? "http://localhost:3000";
const b = await chromium.launch();
let failed = 0;
const ok = (c, m) => { if (!c) throw new Error(m); };
const wait = (p, f, a) => p.waitForFunction(f, a, { timeout: 12000 });
const tests = {
  "intro plays, then skips": async (p) => {
    await p.goto(`${base}/?quality=low`);
    const skip = p.getByRole("button", { name: "Skip introduction" });
    await skip.click({ timeout: 15000 });
    await skip.waitFor({ state: "detached" });
    ok(await p.evaluate(() => document.documentElement.style.overflow === ""), "scroll still locked");
  },
  "scroll story reverses exactly": async (p) => {
    await p.goto(`${base}/?skip&quality=low`);
    await p.waitForTimeout(1500);
    const at = (k) => p.evaluate((k) => { const e = document.getElementById("journey"); scrollTo(0, (e.offsetHeight - innerHeight) * k); }, k);
    const state = () => p.evaluate(() => [...document.querySelectorAll("[data-line],[data-body],[data-hold]")].map((e) => { const s = getComputedStyle(e); return `${(+s.opacity).toFixed(2)} ${s.transform}`; }).join("|"));
    await at(0.3); await p.waitForTimeout(1800); const a = await state();
    await at(1); await p.waitForTimeout(1500);
    ok((await p.locator("header").innerText()).includes("Mars"), "chapter indicator did not reach Mars");
    await at(0.3); await p.waitForTimeout(1800);
    ok(a === (await state()), "state differs after reversing");
  },
  "palette, menu and routes by keyboard": async (p) => {
    await p.goto(`${base}/plan?quality=low`);
    await p.waitForTimeout(1200);
    await p.keyboard.press("Control+k"); await p.keyboard.type("control"); await p.keyboard.press("Enter");
    await p.waitForURL("**/control");
    await p.getByRole("dialog").waitFor({ state: "detached" });
    await p.waitForTimeout(400);
    const menu = p.getByRole("button", { name: "Menu" });
    await menu.focus(); await p.keyboard.press("Enter");
    await p.getByRole("dialog", { name: "Menu" }).waitFor();
    for (let i = 0; i < 12; i++) await p.keyboard.press("Tab");
    ok(await p.evaluate(() => document.activeElement.closest("[role=dialog]") !== null), "focus escaped the menu");
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "detached" });
  },
  "hangar: modes, explode, parts, materials": async (p) => {
    await p.goto(`${base}/vehicle?quality=low`);
    await p.waitForTimeout(2500);
    const shot = async () => (await p.locator("canvas").screenshot()).toString("base64");
    let last = await shot();
    for (const n of ["Wire", "X-ray", "Solid", "Carbon", "Ion"]) { await p.getByRole("radio", { name: n, exact: true }).check({ force: true }); await p.waitForTimeout(500); const s = await shot(); ok(s !== last, `${n} changed nothing`); last = s; }
    await p.getByRole("button", { name: "Ion array" }).click();
    await p.getByText("3,200 s").waitFor();
    await p.getByRole("button", { name: "Whole ship" }).click();
    await p.getByRole("button", { name: "Exploded view" }).click();
    await p.getByRole("button", { name: "Reassemble" }).click();
    await p.waitForTimeout(1500);
    const box = await p.locator("canvas").boundingBox(); let hit = false;
    for (const x of [0.6, 0.55, 0.65, 0.7]) { await p.mouse.click(box.x + box.width * x, box.y + box.height * 0.5); await p.waitForTimeout(500); if (await p.getByRole("button", { name: "Whole ship" }).count()) { hit = true; break; } }
    ok(hit, "clicking the model selected nothing");
  },
  "solar system: speed, pause, focus, signal arrives": async (p) => {
    await p.goto(`${base}/system?quality=low`);
    await p.waitForTimeout(2500);
    const date = () => p.locator("label .num").first().innerText();
    await p.getByRole("slider", { name: "Simulation speed" }).fill("5");
    const d0 = await date(); await p.waitForTimeout(1200); ok(d0 !== (await date()), "clock did not run");
    await p.getByRole("button", { name: "Pause", exact: true }).click(); await p.waitForTimeout(400);
    const d1 = await date(); await p.waitForTimeout(700); ok(d1 === (await date()), "pause ignored");
    await p.getByRole("button", { name: "Moon" }).click();
    await p.getByLabel("Send a message").fill("Hello"); await p.getByRole("button", { name: "Send", exact: true }).click();
    await p.getByText("Signal reached Moon").waitFor({ timeout: 6000 });
  },
  "control: pause, scrub, engine failure, undo": async (p) => {
    await p.goto(`${base}/control`);
    const timer = p.getByRole("timer"), seek = p.getByRole("slider", { name: "Mission time" });
    await timer.waitFor(); await p.waitForTimeout(800);
    await p.getByRole("button", { name: "Pause", exact: true }).click();
    const t = await timer.innerText(); await p.waitForTimeout(500); ok(t === (await timer.innerText()), "pause ignored");
    await seek.fill("0.1"); const alt = await p.locator("figure").first().innerText();
    await seek.fill("0.6"); await seek.fill("0.1"); ok(alt === (await p.locator("figure").first().innerText()), "scrub not reversible");
    await p.getByRole("button", { name: "Fail an engine now" }).click();
    await p.getByRole("button", { name: "Undo the failure" }).waitFor();
    await seek.fill("0.15"); await p.getByText("8 of 9 engines").waitFor();
    await p.getByRole("button", { name: "Undo the failure" }).click();
  },
  "planner: validates, persists, downloads": async (p) => {
    await p.goto(`${base}/plan`);
    await p.waitForTimeout(1000);
    await p.getByRole("button", { name: "Manifest" }).click();
    await p.getByLabel(/Payload, up to/).fill("999");
    await p.getByText(/carries up to 40 t/).waitFor();
    ok(await p.getByRole("button", { name: "Continue" }).isDisabled(), "invalid step can continue");
    await p.getByLabel(/Payload, up to/).fill("21"); await p.waitForTimeout(200);
    await p.reload(); await p.waitForTimeout(1000);
    await p.getByRole("button", { name: "Summary" }).click();
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Download summary" }).click()]);
    ok(readFileSync(await dl.path(), "utf8").includes("Payload | 21 t"), "download lost the saved payload");
  },
  "no WebGL: every scene has a fallback": async (p) => {
    await p.goto(`${base}/system?nowebgl`); await p.getByRole("group", { name: "Map of the solar system" }).waitFor();
    await p.goto(`${base}/vehicle?nowebgl`); await p.getByAltText("The Meridian spacecraft").waitFor();
    await p.goto(`${base}/?nowebgl&skip`); await p.locator("img[src*=chapter-0]").waitFor();
  },
  "no horizontal overflow, 360 to 1920": async (p) => {
    for (const r of ["/", "/vehicle", "/system", "/control", "/plan"]) for (const w of [360, 768, 1280, 1920]) {
      await p.setViewportSize({ width: w, height: 800 }); await p.goto(`${base}${r}?nowebgl&skip`); await p.waitForTimeout(250);
      const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${r} at ${w}: ${o}px`);
    }
  },
  "memory: repeated routing frees contexts": async (p) => {
    await p.goto(`${base}/vehicle?quality=low`); await p.waitForTimeout(1200);
    for (let i = 0; i < 4; i++) for (const n of ["System", "Vehicle"]) { await p.getByRole("navigation", { name: "Main" }).getByRole("link", { name: n }).click(); await p.waitForTimeout(700); }
    await wait(p, () => document.querySelectorAll("canvas").length === 1);
  },
};
const list = Object.entries(tests).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
await Promise.all([0, 1, 2].map(async () => {
  for (let t; (t = list.shift()); ) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [];
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    const t0 = Date.now();
    try { await t[1](p); ok(!errs.length, `console: ${errs[0]}`); console.log("pass", t[0], `${Date.now() - t0}ms`); }
    catch (e) { failed++; console.log("FAIL", t[0], String(e.message).slice(0, 400)); }
    await ctx.close();
  }
}));
await b.close();
process.exit(failed ? 1 : 0);
