# AETHER

An interactive site for a fictional aerospace company. Next.js, TypeScript, Tailwind, React Three Fiber, GLSL, GSAP, Framer Motion and Lenis. All 3D is procedural; there are no models or videos.

## Run

```bash
npm install
```
```bash
npm run build && npm start
```

Development: `npm run dev`. Needs Node 22.18 or later. The build downloads the Archivo font from Google Fonts.

## Pages

| Route | What it does |
|---|---|
| `/` | Skippable introduction, then six chapters from Earth to Mars, driven by scroll |
| `/vehicle` | Spacecraft configurator: rotate, zoom, explode, wireframe, X-ray, finishes, engines |
| `/system` | Solar system positioned from J2000 orbital elements |
| `/control` | Mission control over one shared ascent simulation |
| `/plan` | Mission planner with validation, saved state and a Markdown download |

Ctrl or Cmd + K opens the command palette.

## Three original features

- **Light-speed messages** (`/system`): a message to another world arrives after the real light travel time, on whichever page you are.
- **What-if flight** (`/control`): fail an engine at any moment. The flight is solved again and compared with the one that would have been. The timeline scrubs both ways.
- **Hull audio** (Menu, Sound): synthesized sound follows air density, so the engine roar fades as you leave the atmosphere.

## Structure

- `src/sim`: deterministic ascent solver, run in a Web Worker. Every dashboard panel samples the same record.
- `src/lib`: ephemeris, launch windows, mission model. No UI dependencies.
- `src/three`: shaders, procedural ship, settlements and scenes. `Stage.tsx` owns quality tiers, adaptive resolution, visibility pausing and fallbacks.
- `src/components`: pages and interface. `src/state`: shared and persisted state.

The journey camera is a pure function of scroll position, which is why it reverses cleanly.

URL switches: `?quality=low|mid|high`, `?skip` (no introduction), `?nowebgl` (fallbacks).

## Checks

```bash
npm run typecheck && npm run lint && npm test
```

Browser tests need Playwright available to Node and a running server: `npm run test:e2e`.

Mission, vehicle and launch figures are illustrative, not operational guidance.
