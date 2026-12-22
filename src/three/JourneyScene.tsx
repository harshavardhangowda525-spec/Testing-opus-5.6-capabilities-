"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { bodyById } from "@/lib/bodies";
import { live, useSaved, type Tier } from "@/state/store";
import { atmosphereMaterial, planetMaterial, starField, sunGlowMaterial } from "./shaders";
import { buildSettlement } from "./settlement";
import { Ship } from "./ship";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const EARTH = V(0, 0, 0), MOON = V(400, 80, -1400), MARS = V(-300, 80, -3000);
const RE = 100, RL = 60, RM = 80;

/**
 * Every shot is a pose; the scene is a pure function of u, so scrolling
 * backwards retraces exactly. u = -1 opens the introduction, 0..5 are chapters.
 */
interface Pose { anchor: THREE.Vector3; az: number; el: number; dist: number; ship: THREE.Vector3; rot: [number, number, number]; scale: number; thrust: number; sun: THREE.Vector3; key: number; shift: [number, number]; stars: number }
const POSES: Pose[] = [
  { anchor: V(0, 40, 0), az: 0.5, el: 0.12, dist: 420, ship: V(-14, 74, 40), rot: [0.2, 0.9, 0.2], scale: 0.7, thrust: 0, sun: V(-0.35, 0.1, -1), key: 1, shift: [0, 0], stars: 1 },
  { anchor: V(0, 113, 10), az: 0.12, el: 0.02, dist: 25, ship: V(0, 0, 0), rot: [0.5, 0.62, 0.3], scale: 1, thrust: 1, sun: V(-0.62, 0.3, -0.72), key: 3.4, shift: [-0.17, 0.1], stars: 0.9 },
  { anchor: V(6, 106.5, -10), az: -0.5, el: 0.07, dist: 21, ship: V(0, 0, 0), rot: [0.9, 0.3, 0.95], scale: 1, thrust: 1.2, sun: V(-0.5, 0.42, -0.75), key: 3.6, shift: [-0.23, 0], stars: 0.25 },
  { anchor: V(14, 114, -30), az: 0.55, el: 0.3, dist: 27, ship: V(0, 0, 0), rot: [1.5, 0.25, 0.02], scale: 1, thrust: 0.1, sun: V(-0.5, 0.75, 0.42), key: 4, shift: [0.22, 0.02], stars: 0.8 },
  { anchor: V(70, 170, -560), az: 2.75, el: 0.1, dist: 30, ship: V(0, 0, 0), rot: [2.3, 0.35, 0.12], scale: 1, thrust: 0.9, sun: V(-0.85, 0.35, -0.1), key: 3.6, shift: [-0.24, 0.02], stars: 1.3 },
  { anchor: V(400.4, 141.2, -1402.4), az: 0.42, el: 0.13, dist: 10.5, ship: V(-1.6, 1.5, 1.4), rot: [0, 0.4, 1.571], scale: 0.2, thrust: 0.5, sun: V(-0.86, 0.3, -0.34), key: 4.2, shift: [0.12, -0.12], stars: 1.1 },
  { anchor: V(-299.6, 161.3, -3003.4), az: -0.38, el: 0.12, dist: 13, ship: V(1.6, 1.35, 2.4), rot: [0, 0.2, 1.571], scale: 0.2, thrust: 0, sun: V(0.8, 0.26, -0.5), key: 3.2, shift: [-0.14, -0.1], stars: 0.25 },
];

const mix = THREE.MathUtils.lerp;
export default function JourneyScene({ tier, drive }: { tier: Tier; drive: { u: number } }) {
  const { scene, camera, size, gl } = useThree();
  const { finish, propulsion } = useSaved();
  const smooth = useRef(drive.u);
  const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const w = useMemo(() => {
    const sun = V(0, 0, 1), root = new THREE.Group(), trash: { dispose: () => void }[] = [];
    const seg = tier === "low" ? 96 : 192;
    const planet = (c: THREE.Vector3, r: number, id: "earth" | "moon" | "mars", rot = 0) => {
      const b = bodyById(id), g = new THREE.SphereGeometry(r, seg, seg / 2), m = planetMaterial(b.kind, b.colors, tier, sun);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.copy(c);
      // Tilted so routes and landing sites sit at temperate latitudes, not on polar ice.
      mesh.rotation.set(1.15, rot, 0);
      mesh.renderOrder = 1;
      root.add(mesh);
      trash.push(g, m);
      return mesh;
    };
    const air = (c: THREE.Vector3, r: number, t: number, beta: [number, number, number], k: number) => {
      const g = new THREE.SphereGeometry(r + t, 96, 64), m = atmosphereMaterial(c, r, t, beta, sun, tier, k), mesh = new THREE.Mesh(g, m);
      mesh.position.copy(c);
      mesh.renderOrder = 2;
      root.add(mesh);
      trash.push(g, m);
      return mesh;
    };
    const earth = planet(EARTH, RE, "earth", 1.3), moon = planet(MOON, RL, "moon"), mars = planet(MARS, RM, "mars", 2);
    const earthAir = air(EARTH, RE, 9, [0.32, 0.78, 1.9], 1.5), marsAir = air(MARS, RM, 7, [1.5, 0.95, 0.62], 0.55);
    const stars = starField(tier === "low" ? 2500 : 7000, 4000);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunGlowMaterial());
    glow.scale.setScalar(1100);
    glow.renderOrder = 2;
    glow.frustumCulled = false;
    root.add(stars, glow);
    const key = new THREE.DirectionalLight("#fff3e4", 3);
    key.castShadow = tier !== "low";
    key.shadow.mapSize.setScalar(tier === "high" ? 2048 : 1024);
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 120 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight("#8fb2e0", 0.35);
    root.add(key, key.target, rim, rim.target);
    // Drifting particulate: streaks in deep space, dust on Mars.
    const n = tier === "low" ? 160 : 420, dust = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 1), new THREE.MeshBasicMaterial({ color: "#cfd6de", transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), n);
    dust.frustumCulled = false;
    dust.renderOrder = 6;
    const seeds = Float32Array.from({ length: n * 3 }, (_, i) => { const s = Math.sin(i * 91.7) * 4375.5; return s - Math.floor(s); });
    root.add(dust);
    trash.push(stars.geometry, stars.material as THREE.Material, glow.geometry, glow.material, dust.geometry, dust.material as THREE.Material, dust, key.shadow);
    return { sun, root, trash, earth, moon, mars, earthAir, marsAir, stars, glow, key, rim, dust, seeds, m4: new THREE.Matrix4(), look: V(0, 0, 0), anchor: V(0, 0, 0), bases: null as null | { moon: ReturnType<typeof buildSettlement>; mars: ReturnType<typeof buildSettlement> } };
  }, [tier]);
  const ship = useMemo(() => new Ship("titanium", "nuclear"), []);

  useEffect(() => {
    scene.add(w.root);
    w.root.add(ship.root);
    // Settlements are far away: build them after first paint.
    const id = setTimeout(() => {
      const mk = (k: "moon" | "mars", c: THREE.Vector3, r: number) => { const s = buildSettlement(k, r, bodyById(k).colors, tier !== "low"); s.root.position.copy(c); w.root.add(s.root); return s; };
      w.bases = { moon: mk("moon", MOON, RL), mars: mk("mars", MARS, RM) };
    }, 900);
    const move = (e: PointerEvent) => { pointer.current.x = e.clientX / innerWidth - 0.5; pointer.current.y = e.clientY / innerHeight - 0.5; };
    if (matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) addEventListener("pointermove", move, { passive: true });
    return () => {
      clearTimeout(id);
      removeEventListener("pointermove", move);
      scene.remove(w.root);
      if (w.bases) for (const b of [w.bases.moon, w.bases.mars]) { w.root.remove(b.root); b.dispose(); }
      w.bases = null;
    };
  }, [scene, w, ship, tier]);
  useEffect(() => () => { w.trash.forEach((d) => d.dispose()); }, [w]);
  useEffect(() => () => ship.dispose(), [ship]);
  useEffect(() => { ship.setFinish(finish); ship.setPropulsion(propulsion); }, [ship, finish, propulsion]);

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1), t = clock.elapsedTime;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    smooth.current = still || Math.abs(drive.u - smooth.current) > 1.5 ? drive.u : THREE.MathUtils.damp(smooth.current, drive.u, 7, dt);
    const u = THREE.MathUtils.clamp(smooth.current, -1, 5), i = Math.min(5, Math.floor(u + 1)), f = u + 1 - i;
    const a = POSES[i], b = POSES[Math.min(6, i + 1)], s = i === 0 ? f : mix(f, f * f * f * (f * (f * 6 - 15) + 10), 0.88);
    w.anchor.lerpVectors(a.anchor, b.anchor, s);
    if (i >= 3) w.anchor.y += Math.sin(s * Math.PI) * 60;
    const p = pointer.current;
    p.sx = THREE.MathUtils.damp(p.sx, p.x, 3, dt);
    p.sy = THREE.MathUtils.damp(p.sy, p.y, 3, dt);
    const breathe = still ? 0 : Math.sin(t * 0.13) * 0.025;
    const portrait = size.width < size.height;
    // Distance interpolates geometrically, so the opening dolly reads at every scale.
    const dist = Math.exp(mix(Math.log(a.dist), Math.log(b.dist), s)) * (portrait ? 1.55 : 1);
    const az = mix(a.az, b.az, s) + breathe - p.sx * 0.16 + (f - 0.5) * 0.1 * Math.sin(f * Math.PI), el = mix(a.el, b.el, s) + p.sy * 0.07;
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(w.anchor);
    camera.up.set(0, 1, 0);
    camera.lookAt(w.anchor);
    const sx = portrait ? 0 : mix(a.shift[0], b.shift[0], s), sy = portrait ? 0.16 : mix(a.shift[1], b.shift[1], s);
    (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, sx * size.width, sy * size.height, size.width, size.height);
    w.sun.lerpVectors(a.sun, b.sun, s).normalize();

    ship.root.position.lerpVectors(a.ship, b.ship, s);
    if (portrait) ship.root.position.x *= 0.35;
    ship.root.position.add(w.anchor);
    ship.root.rotation.set(mix(a.rot[0], b.rot[0], s) + (still ? 0 : Math.sin(t * 0.21) * 0.05), mix(a.rot[1], b.rot[1], s), mix(a.rot[2], b.rot[2], s), "YZX");
    ship.root.scale.setScalar(mix(a.scale, b.scale, s));
    ship.update(t, mix(a.thrust, b.thrust, s) * (0.94 + 0.06 * Math.sin(t * 31)));

    w.key.target.position.copy(w.anchor);
    w.key.position.copy(w.sun).multiplyScalar(60).add(w.anchor);
    w.key.intensity = mix(a.key, b.key, s);
    w.rim.position.copy(w.anchor).add(camera.position).sub(w.anchor).addScaledVector(w.sun, -20);
    w.rim.target.position.copy(w.anchor);
    w.glow.position.copy(camera.position).addScaledVector(w.sun, 3600);
    w.stars.position.copy(camera.position);
    const sm = w.stars.material as THREE.ShaderMaterial;
    sm.uniforms.uK.value = mix(a.stars, b.stars, s);
    sm.uniforms.uDpr.value = gl.getPixelRatio();
    (w.glow.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    w.earth.rotation.y = 1.3 + t * 0.0025;
    (w.earth.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    // Bodies out of the current act are not drawn at all.
    w.earth.visible = w.earthAir.visible = u < 4;
    w.moon.visible = u > 2.4 && u < 4.9;
    w.mars.visible = w.marsAir.visible = u > 3.6;
    if (w.bases) { w.bases.moon.root.visible = u > 3.2 && u < 4.8; w.bases.mars.root.visible = u > 4.2; }

    // Close up, detailed terrain takes over; the smooth sphere sinks beneath it.
    w.moon.scale.setScalar(1 - 0.035 * THREE.MathUtils.smoothstep(1 - Math.abs(u - 4), 0.35, 0.8));
    w.mars.scale.setScalar(1 - 0.03 * THREE.MathUtils.smoothstep(u, 4.35, 4.8));

    // Particles: length follows scroll velocity, direction follows travel.
    const deep = Math.max(0, 1 - Math.abs(u - 3) * 1.1), onMars = THREE.MathUtils.smoothstep(u, 4.5, 5);
    const amt = Math.max(deep, onMars * 0.7);
    w.dust.visible = amt > 0.02;
    if (w.dust.visible) {
      const m = w.dust.material as THREE.MeshBasicMaterial;
      m.opacity = amt * 0.4;
      m.color.set(onMars > 0 ? "#d9a27a" : "#cfd6de");
      const span = 40, len = onMars > 0 ? 0.05 : 0.5 + Math.min(6, Math.abs(live.velocity) * 0.12);
      for (let k = 0; k < w.dust.count; k++) {
        const fr = (o: number, d: number) => { const q = w.seeds[k * 3 + o] + d; return (q - Math.floor(q) - 0.5) * span; };
        w.m4.makeScale(1, 1, len).setPosition(w.anchor.x + fr(0, onMars > 0 ? t * 0.02 : 0), w.anchor.y + fr(1, 0) * 0.6, w.anchor.z + fr(2, still ? 0 : t * (onMars > 0 ? 0.004 : 0.09)));
        w.dust.setMatrixAt(k, w.m4);
      }
      w.dust.instanceMatrix.needsUpdate = true;
    }
    live.density = u < 0 ? 0.4 : u < 2 ? Math.exp(-u * 3.2) : u > 4.4 ? onMars * 0.12 : 0;
    live.thrust = mix(a.thrust, b.thrust, s);
  });
  return null;
}
