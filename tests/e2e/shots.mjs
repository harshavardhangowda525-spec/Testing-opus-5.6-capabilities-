// Captures rendered views: node tests/e2e/shots.mjs <outDir> <name,name|all> [quality] [plates]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [out, only, quality = "mid"] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3000";
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 };
const chapter = (i) => async (p) => {
  await p.evaluate((k) => { const e = document.getElementById("journey"); scrollTo(0, (e.offsetHeight - innerHeight) * (k / 5)); }, i);
};
const views = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [[`c${i}`, ["/?skip", D, chapter(i)]], [`m${i}`, ["/?skip", M, chapter(i)]]])),
  index: ["/?skip", D, (p) => p.evaluate(() => scrollTo(0, document.getElementById("journey").offsetHeight))],
  vehicle: ["/vehicle?", D], explode: ["/vehicle?", D, (p) => p.getByRole("button", { name: "Exploded view" }).click()],
  xray: ["/vehicle?", D, (p) => p.getByText("X-ray").click()], wire: ["/vehicle?", D, (p) => p.getByText("Wire", { exact: true }).click()],
  part: ["/vehicle?", D, (p) => p.getByRole("button", { name: "Radiators" }).click()],
  system: ["/system?", D], earth: ["/system?", D, (p) => p.getByRole("button", { name: "Earth" }).click()], saturn: ["/system?", D, (p) => p.getByRole("button", { name: "Saturn" }).click()],
  control: ["/control?", D, (p) => p.getByText("60×").click()], plan: ["/plan?", D],
  summary: ["/plan?", D, (p) => p.getByRole("button", { name: "Summary" }).click()],
  mvehicle: ["/vehicle?", M], msystem: ["/system?", M], mcontrol: ["/control?", M], mplan: ["/plan?", M],
  menu: ["/plan?", D, (p) => p.getByRole("button", { name: "Menu" }).click()], mmenu: ["/plan?", M, (p) => p.getByRole("button", { name: "Menu" }).click()],
};
const names = only === "all" ? Object.keys(views) : only.split(",");
const b = await chromium.launch();
await Promise.all([0, 1, 2].map(async (lane) => {
  for (let i = lane; i < names.length; i += 3) {
    const [url, vp, step] = views[names[i]];
    const p = await b.newPage({ viewport: vp });
    p.on("console", (m) => m.type() === "error" && console.log(names[i], m.text().slice(0, 300)));
    p.on("pageerror", (e) => console.log(names[i], "PAGEERROR", e.message.slice(0, 300)));
    await p.goto(`${base}${url}&quality=${quality}`);
    await p.waitForTimeout(2200);
    if (step) await step(p);
    await p.waitForTimeout(6500);
    if (process.argv[5]) await p.addStyleTag({ content: "main>*:not([data-journey-canvas]) , header, .grain, main .pointer-events-none{visibility:hidden!important} main>[data-cursor],main [data-cursor] *{visibility:visible!important} [data-cursor] [aria-hidden] span{visibility:hidden!important}" });
    await p.screenshot({ path: `${out}/${names[i]}.png`, timeout: 60000 });
    await p.close();
  }
}));
await b.close();
