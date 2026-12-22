"use client";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BODIES, bodyById, heliocentric, orbitPath, type BodyId } from "@/lib/bodies";
import type { Signal, Tier } from "@/state/store";
import { atmosphereMaterial, planetMaterial, starField, sunGlowMaterial } from "./shaders";

export interface Clock { ms: number; speed: number; running: boolean }
interface Props { tier: Tier; clock: Clock; focus: BodyId; trueScale: boolean; onFocus: (b: BodyId) => void; labels: RefObject<HTMLDivElement | null>; signals: Signal[] }

/** Radial compression, r → k·r^p. True scale is the same map with p = 1. */
const place = (p: readonly number[], blend: number, out: THREE.Vector3) => {
  const r = Math.hypot(p[0], p[1], p[2]) || 1e-6;
  const k = Math.exp(THREE.MathUtils.lerp(Math.log(9.5 * Math.pow(r, 0.5)), Math.log(4 * r + 2.2), blend)) / r;
  return out.set(p[0] * k, p[2] * k, -p[1] * k);
};

export default function OrreryScene({ tier, clock, focus, trueScale, onFocus, labels, signals }: Props) {
  const { camera, gl, scene, size } = useThree();
  const ctl = useRef<OrbitControls | null>(null);
  const st = useRef({ blend: 0, fly: 1, last: new THREE.Vector3(), v: new THREE.Vector3(), d: new THREE.Vector3() });
  const w = useMemo(() => {
    const root = new THREE.Group(), trash: { dispose: () => void }[] = [];
    const nodes = BODIES.map((b) => {
      const sun = new THREE.Vector3(1, 0, 0), seg = tier === "low" ? 40 : 72, g = new THREE.SphereGeometry(b.show, seg, seg / 2), m = planetMaterial(b.kind, b.colors, tier === "high" ? "mid" : "low", sun);
      const mesh = new THREE.Mesh(g, m), pos = new THREE.Vector3(), pivot = new THREE.Group();
      mesh.userData.body = b.id;
      mesh.renderOrder = 1;
      pivot.add(mesh);
      root.add(pivot);
      trash.push(g, m);
      // Generous invisible target for small bodies
      const hg = new THREE.SphereGeometry(Math.max(0.7, b.show * 1.4), 10, 8), hit = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      hit.userData.body = b.id;
      if (b.id !== "moon") pivot.add(hit);
      trash.push(hg, hit.material);
      if (b.id === "earth" || b.id === "venus" || b.id === "mars") {
        const t = b.show * 0.14, ag = new THREE.SphereGeometry(b.show + t, 48, 32), am = atmosphereMaterial(pos, b.show, t, b.id === "earth" ? [0.32, 0.78, 1.9] : [1.3, 1, 0.7], sun, "low", b.id === "mars" ? 0.4 : 1.1);
        am.depthTest = true; am.side = THREE.FrontSide;
        const a = new THREE.Mesh(ag, am); a.renderOrder = 2; a.raycast = () => {}; pivot.add(a); trash.push(ag, am);
      }
      if (b.id === "saturn") {
        const rg = new THREE.RingGeometry(b.show * 1.25, b.show * 2.3, 128, 1), rm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { R: { value: b.show } }, vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 p;uniform float R;float h(float n){return fract(sin(n)*43758.5);}void main(){float r=length(p)/R;float b=.45+.35*h(floor(r*46.))+.2*h(floor(r*130.));float gap=smoothstep(.02,.04,abs(r-1.95));float a=smoothstep(1.25,1.5,r)*smoothstep(2.3,2.24,r)*gap*b;gl_FragColor=vec4(vec3(.86,.78,.62)*b,a*.85);}" });
        const ring = new THREE.Mesh(rg, rm); ring.rotation.x = -Math.PI / 2 + 0.47; ring.raycast = () => {}; ring.renderOrder = 4; pivot.add(ring); trash.push(rg, rm);
      }
      const path = b.el ? orbitPath(b) : [], lg = new THREE.BufferGeometry(), lm = new THREE.LineBasicMaterial({ color: "#aeb4bd", transparent: true, opacity: 0.22, depthWrite: false });
      lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(path.length * 3), 3));
      const line = new THREE.Line(lg, lm); line.frustumCulled = false; line.raycast = () => {}; root.add(line); trash.push(lg, lm);
      return { b, mesh, pivot, sun, pos, path, line, lm, au: [0, 0, 0] as [number, number, number] };
    });
    const stars = starField(tier === "low" ? 2500 : 6000, 900);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunGlowMaterial());
    glow.scale.setScalar(9); glow.raycast = () => {}; glow.renderOrder = 5;
    (glow.material as THREE.ShaderMaterial).uniforms.uK.value = 0.5;
    const mg = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const measure = new THREE.Line(mg, new THREE.LineBasicMaterial({ color: "#eceae6", transparent: true, opacity: 0.75 }));
    measure.frustumCulled = false; measure.raycast = () => {};
    const pg = new THREE.SphereGeometry(0.09, 10, 8), pulse = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: "#fff" }), 6);
    pulse.frustumCulled = false; pulse.raycast = () => {};
    root.add(stars, glow, measure, pulse);
    trash.push(stars.geometry, stars.material as THREE.Material, glow.geometry, glow.material, mg, measure.material, pg, pulse.material as THREE.Material, pulse);
    return { root, trash, nodes, stars, glow, measure, pulse, m4: new THREE.Matrix4(), drawn: -1 };
  }, [tier]);
  const home = size.width < size.height ? 62 : 40;

  useEffect(() => { scene.add(w.root); return () => { scene.remove(w.root); w.trash.forEach((d) => d.dispose()); }; }, [scene, w]);
  useEffect(() => {
    camera.position.set(0, 20, 34).setLength(home);
    const c = (ctl.current = new OrbitControls(camera, gl.domElement));
    Object.assign(c, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 0.6, maxDistance: 260 });
    const start = () => { st.current.fly = 0; };
    c.addEventListener("start", start);
    return () => c.dispose();
  }, [camera, gl, home]);
  useEffect(() => { st.current.fly = 1; }, [focus, trueScale]);

  useFrame(({ clock: ck }, dtRaw) => {
    const s = st.current, c = ctl.current, dt = Math.min(dtRaw, 0.1);
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (clock.running) clock.ms += dt * clock.speed * 86400000;
    s.blend = still ? +trueScale : THREE.MathUtils.damp(s.blend, +trueScale, 3, dt);
    const redraw = Math.abs(s.blend - w.drawn) > 0.0005;
    for (const n of w.nodes) {
      heliocentric(n.b, clock.ms, n.au);
      if (n.b.id === "sun") n.pos.set(0, 0, 0);
      else if (n.b.id === "moon") {
        const e = w.nodes[3];
        n.pos.set(n.au[0] - e.au[0], 0, -(n.au[1] - e.au[1])).setLength(1.05).add(e.pos);
      } else place(n.au, s.blend, n.pos);
      n.pivot.position.copy(n.pos);
      n.sun.copy(n.pos).negate().normalize();
      n.mesh.rotation.y = ((clock.ms / 3600000 / n.b.dayHours) % 1) * Math.PI * 2;
      n.lm.opacity = n.b.id === focus ? 0.7 : 0.2;
      (n.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = ck.elapsedTime;
      if (redraw && n.path.length) {
        const a = n.line.geometry.attributes.position as THREE.BufferAttribute;
        n.path.forEach((p, i) => { place(p, s.blend, s.v); a.setXYZ(i, s.v.x, s.v.y, s.v.z); });
        a.needsUpdate = true;
      }
    }
    if (redraw) w.drawn = s.blend;
    const t = w.nodes.find((n) => n.b.id === focus)!, whole = focus === "sun";
    // Follow the body, then ease in to a framing distance.
    s.d.copy(camera.position).sub(c.target);
    if (s.fly) {
      const want = whole ? home * (trueScale ? 3.2 : 1) : t.b.show * (size.width < size.height ? 13 : 8), e = still ? 1 : 1 - Math.exp(-2.6 * dt);
      s.last.lerp(t.pos, e);
      const len = Math.exp(THREE.MathUtils.lerp(Math.log(s.d.length()), Math.log(want), e));
      // Swing round to the lit side on approach.
      if (!whole) { s.v.copy(t.sun).applyAxisAngle(camera.up, 0.85).setY(0.28).normalize(); s.d.normalize().lerp(s.v, e * 0.9).normalize(); }
      s.d.setLength(len);
      if (s.last.distanceTo(t.pos) < 0.002 && Math.abs(len - want) < 0.01 * want) s.fly = 0;
    } else s.last.copy(t.pos);
    c.target.copy(s.last);
    camera.position.copy(s.last).add(s.d);
    c.update();
    const cam = camera as THREE.PerspectiveCamera, pt = size.width < size.height;
    cam.setViewOffset(size.width, size.height, pt ? 0 : size.width * -0.1, pt ? size.height * 0.16 : 0, size.width, size.height);
    w.stars.position.copy(camera.position);
    (w.stars.material as THREE.ShaderMaterial).uniforms.uDpr.value = gl.getPixelRatio();

    const earth = w.nodes[3];
    w.measure.visible = focus !== "earth";
    const ma = w.measure.geometry.attributes.position as THREE.BufferAttribute;
    ma.setXYZ(0, earth.pos.x, earth.pos.y, earth.pos.z); ma.setXYZ(1, t.pos.x, t.pos.y, t.pos.z); ma.needsUpdate = true;
    const now = Date.now();
    let k = 0;
    for (const g of signals) if (g.arrives > now && k < 6) {
      const to = w.nodes.find((n) => n.b.id === g.to)!;
      w.pulse.setMatrixAt(k++, w.m4.makeTranslation(s.v.lerpVectors(earth.pos, to.pos, (now - g.sent) / (g.arrives - g.sent))));
    }
    w.pulse.count = k;
    if (k) w.pulse.instanceMatrix.needsUpdate = true;

    const host = labels.current;
    if (host) {
      camera.updateMatrixWorld();
      w.nodes.forEach((n, i) => {
        const el = host.children[i] as HTMLElement, p = s.v.copy(n.pos).project(camera);
        const on = p.z < 1 && n.b.id !== focus && Math.abs(p.x) < 1.1 && !(n.b.id === "moon" && focus !== "earth");
        el.style.visibility = on ? "visible" : "hidden";
        if (on) el.style.transform = `translate(${((p.x + 1) / 2) * size.width}px,${((1 - p.y) / 2) * size.height}px)`;
      });
    }
  });
  const pick = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 5) return; e.stopPropagation(); onFocus(bodyById(e.object.userData.body as BodyId).id); };
  return <primitive object={w.root} onClick={pick} />;
}
