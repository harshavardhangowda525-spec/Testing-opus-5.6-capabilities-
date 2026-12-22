"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Tier } from "@/state/store";

/** A scene that throws (missing texture, driver fault) yields to its still image. */
class Guard extends Component<{ children: ReactNode; onFail: () => void }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

let cached: { tier: Tier; webgl: boolean } | null = null;

/** One throwaway context decides whether WebGL exists and how much to ask of it. */
export function probe(): { tier: Tier; webgl: boolean } {
  if (cached) return cached;
  const force = new URLSearchParams(location.search);
  if (force.has("nowebgl")) return (cached = { tier: "low", webgl: false });
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return (cached = { tier: "low", webgl: false });
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  const coarse = matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  let tier: Tier = coarse ? "mid" : "high";
  if (/swiftshader|llvmpipe|software/i.test(name) || cores <= 2) tier = "low";
  else if (/intel(?!.*arc)/i.test(name) || cores <= 4) tier = "mid";
  const q = force.get("quality");
  if (q === "low" || q === "mid" || q === "high") tier = q;
  return (cached = { tier, webgl: true });
}

const MAX_DPR: Record<Tier, number> = { low: 0.75, mid: 1.25, high: 1.75 };

/** Lowers resolution when frames run long, and recovers it slowly. */
function AdaptiveResolution({ tier }: { tier: Tier }) {
  const setDpr = useThree((s) => s.setDpr);
  const st = useRef({ acc: 0, n: 0, dpr: 0, good: 0 });
  useFrame((_, dt) => {
    const s = st.current, max = Math.min(devicePixelRatio, MAX_DPR[tier]);
    if (!s.dpr) s.dpr = max;
    if (dt > 0.5) return;
    s.acc += dt;
    if (++s.n < 40) return;
    const ms = (s.acc / s.n) * 1000;
    s.acc = s.n = 0;
    let next = s.dpr;
    if (ms > 22) { next = Math.max(0.5, s.dpr * 0.82); s.good = 0; }
    else if (ms < 17.5 && ++s.good > 5) { next = Math.min(max, s.dpr * 1.12); s.good = 0; }
    if (Math.abs(next - s.dpr) > 0.02) setDpr((s.dpr = next));
  });
  return null;
}

/** Softbox studio, rendered once into a prefiltered environment map. */
function Studio({ intensity }: { intensity: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const s = new THREE.Scene();
    const box = (w: number, h: number, p: [number, number, number], k: number, c = "#ffffff") => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...p);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    box(9, 2.2, [0, 7, 1], 9);
    box(1.2, 8, [-8, 1, 3], 7, "#e8efff");
    box(1, 8, [8, 2, -4], 8, "#fff1e0");
    box(12, 0.5, [0, -5, 6], 1.5, "#9fb4d0");
    const pm = new THREE.PMREMGenerator(gl);
    const rt = pm.fromScene(s, 0.02);
    scene.environment = rt.texture;
    scene.environmentIntensity = intensity;
    s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    pm.dispose();
    return () => { scene.environment = null; rt.dispose(); };
  }, [gl, scene, intensity]);
  return null;
}

interface Props { children: (tier: Tier) => ReactNode; fallback: ReactNode; fov?: number; far?: number; near?: number; env?: number; exposure?: number; className?: string; shadows?: boolean; label?: string }

export default function Stage({ children, fallback, fov = 35, far = 200, near = 0.1, env = 0.5, exposure = 1, className, shadows, label }: Props) {
  const [cap, setCap] = useState<{ tier: Tier; webgl: boolean } | null>(null);
  const [lost, setLost] = useState(false);
  const [visible, setVisible] = useState(true);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setCap(probe());
    let inView = true;
    const sync = () => setVisible(inView && !document.hidden);
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); });
    io.observe(host.current!);
    document.addEventListener("visibilitychange", sync);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);
  return (
    <div ref={host} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label || !cap?.webgl || lost ? undefined : true}>
      {cap && (!cap.webgl || lost) && fallback}
      {cap?.webgl && !lost && (
        <Guard onFail={() => setLost(true)}><Canvas
          frameloop={visible ? "always" : "never"}
          dpr={Math.min(devicePixelRatio, MAX_DPR[cap.tier])}
          shadows={shadows && cap.tier !== "low" ? "percentage" : false}
          camera={{ fov, near, far }}
          gl={{ antialias: cap.tier !== "low", powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: exposure }}
          onCreated={({ gl }) => { gl.setClearColor("#000"); gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (gl.domElement.isConnected) setLost(true); }); }}
        >
          <AdaptiveResolution tier={cap.tier} />
          <Studio intensity={env} />
          {children(cap.tier)}
        </Canvas></Guard>
      )}
    </div>
  );
}
