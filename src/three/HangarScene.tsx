"use client";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useSaved, type Tier } from "@/state/store";
import { Ship, type PartId, type ViewMode } from "./ship";

export interface ViewerApi { zoom: (k: number) => void; turn: (x: number, y: number) => void }
interface Props { tier: Tier; mode: ViewMode; open: boolean; selected: PartId | null; onSelect: (p: PartId | null) => void; api: ViewerApi }

export default function HangarScene({ tier, mode, open, selected, onSelect, api }: Props) {
  const { camera, gl, scene, size } = useThree(), { finish, propulsion } = useSaved();
  const ship = useMemo(() => new Ship("titanium", "nuclear"), []);
  const lamp = useRef<THREE.SpotLight>(null);
  const st = useRef({ k: 0, v: 0, idle: 0, fly: 1, target: new THREE.Vector3(), dist: 0, box: new THREE.Box3(), c: new THREE.Vector3(), s: new THREE.Vector3(), dir: new THREE.Vector3() });
  const ctl = useRef<OrbitControls | null>(null);
  const portrait = size.width < size.height;
  const home = portrait ? 45 : 21;

  useEffect(() => {
    camera.position.set(9, 5, 16).setLength(home);
    const c = (ctl.current = new OrbitControls(camera, gl.domElement));
    Object.assign(c, { enableDamping: true, dampingFactor: 0.045, enablePan: false, minDistance: 3, maxDistance: 62, rotateSpeed: 0.75 });
    const s = st.current;
    const start = () => { s.idle = 0; s.fly = 0; };
    c.addEventListener("start", start);
    const off = (theta: number, phi: number) => { const o = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target)); o.theta += theta; o.phi = THREE.MathUtils.clamp(o.phi + phi, 0.05, 3.09); camera.position.setFromSpherical(o).add(c.target); };
    api.turn = (x, y) => { start(); off(x, y); };
    api.zoom = (k) => { start(); const o = camera.position.clone().sub(c.target); o.setLength(THREE.MathUtils.clamp(o.length() * k, 3, 62)); camera.position.copy(o.add(c.target)); };
    return () => { c.dispose(); ctl.current = null; };
  }, [camera, gl, api, home]);
  useEffect(() => { scene.add(ship.root); return () => { scene.remove(ship.root); }; }, [scene, ship]);
  useEffect(() => () => ship.dispose(), [ship]);
  useEffect(() => { ship.setFinish(finish); ship.setPropulsion(propulsion); }, [ship, finish, propulsion]);
  useEffect(() => { ship.setMode(mode, selected); }, [ship, mode, selected]);
  useEffect(() => { st.current.fly = 1; }, [selected, open]);

  useFrame(({ clock, pointer }, dtRaw) => {
    const s = st.current, dt = Math.min(dtRaw, 0.05), c = ctl.current;
    if (!c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Critically tuned spring: opening overshoots a little, like released latches.
    if (still) { s.k = open ? 1 : 0; s.v = 0; } else for (let i = 0; i < 2; i++) { const h = dt / 2; s.v += ((open ? 1 : 0) - s.k) * 46 * h - s.v * 9.5 * h; s.k += s.v * h; }
    ship.explode(Math.max(-0.02, s.k));
    ship.update(clock.elapsedTime, open ? 0 : 0.22);
    s.idle += dt;
    if (s.fly > 0.001) {
      if (selected) { s.box.setFromObject(ship.parts.get(selected)!); s.box.getCenter(s.c); s.box.getSize(s.s); } else s.c.set(0, 0, 0);
      const want = selected ? THREE.MathUtils.clamp(s.s.length() * (portrait ? 3.6 : 2.3), 5, home * 1.1) : home * (open ? 1.32 : 1);
      const e = still ? 1 : 1 - Math.exp(-3.4 * dt);
      const before = s.dir.copy(camera.position).sub(c.target).length();
      c.target.lerp(s.c, e);
      camera.position.copy(s.dir.setLength(THREE.MathUtils.lerp(before, want, e))).add(c.target);
      if (Math.abs(before - want) < 0.02 && c.target.distanceTo(s.c) < 0.01) s.fly = 0;
    }
    c.autoRotate = !still && !selected && s.idle > 2.5;
    c.autoRotateSpeed = 0.5;
    c.update(dt);
    const cam = camera as THREE.PerspectiveCamera;
    if (portrait) cam.setViewOffset(size.width, size.height, 0, size.height * 0.17, size.width, size.height);
    else cam.setViewOffset(size.width, size.height, size.width * -0.12, 0, size.width, size.height);
    lamp.current?.position.set(pointer.x * 12, 9 + pointer.y * 5, 9).applyQuaternion(camera.quaternion);
  });
  const pick = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 5) return; e.stopPropagation(); onSelect(e.object.userData.part as PartId); };
  return (
    <>
      <directionalLight position={[-9, 11, -7]} intensity={3} color="#fff0dd" castShadow shadow-mapSize={tier === "high" ? [2048, 2048] : [1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-12, 12, 12, -12, 1, 40]} />
      </directionalLight>
      <spotLight ref={lamp} intensity={260} angle={0.42} penumbra={1} decay={2} color="#eaf1ff" />
      <primitive object={ship.root} onClick={pick} />
    </>
  );
}
