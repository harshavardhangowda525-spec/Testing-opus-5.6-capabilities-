import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Propulsion } from "@/lib/mission";
import { plumeMaterial, xrayMaterial } from "./shaders";

export type Finish = "titanium" | "ceramic" | "carbon";
export type ViewMode = "solid" | "wireframe" | "xray";
export type PartId = "dock" | "command" | "habitat" | "spine" | "tanks" | "radiators" | "reactor" | "engine";

export interface PartInfo { id: PartId; name: string; does: string; specs: [string, string][] }

export const PARTS: PartInfo[] = [
  { id: "dock", name: "Docking collar", does: "Androgynous port. Any AETHER vehicle can join any other.", specs: [["Clear passage", "1.2 m"], ["Mass", "1.1 t"], ["Capture tolerance", "± 90 mm"]] },
  { id: "command", name: "Command module", does: "Flight deck, and a storm shelter during solar events.", specs: [["Pressurized volume", "38 m³"], ["Windows", "8, fused silica"], ["Shielding", "22 g/cm²"]] },
  { id: "habitat", name: "Habitat", does: "Home for twelve. Water-lined walls double as radiation shielding.", specs: [["Volume", "310 m³"], ["Water recovery", "98%"], ["Mass", "19 t"]] },
  { id: "spine", name: "Spine", does: "Carbon lattice that keeps crew far from the reactor.", specs: [["Length", "46 m"], ["Mass", "3.4 t"], ["Peak load", "2.9 MN"]] },
  { id: "tanks", name: "Propellant tanks", does: "Four cryogenic vessels held near absolute zero by active cooling.", specs: [["Capacity", "420 t"], ["Boil-off", "0.02% per day"], ["Storage", "20 K"]] },
  { id: "radiators", name: "Radiators", does: "In vacuum heat can only leave as light. These panels glow at work.", specs: [["Area", "640 m²"], ["Rejection", "2.1 MW"], ["Working temperature", "820 K"]] },
  { id: "reactor", name: "Shadow shield", does: "Casts a cone of safety over everything forward of it.", specs: [["Materials", "Tungsten, lithium hydride"], ["Mass", "6.8 t"], ["Dose reduction", "10⁵"]] },
  { id: "engine", name: "Engine", does: "", specs: [] },
];

export const ENGINE_INFO: Record<Propulsion, Pick<PartInfo, "name" | "does" | "specs">> = {
  chemical: { name: "Methalox cluster", does: "Three staged-combustion engines for fast, heavy departures.", specs: [["Thrust", "2,400 kN"], ["Specific impulse", "380 s"], ["Restarts", "40"]] },
  nuclear: { name: "Nuclear thermal engine", does: "Hydrogen heated by fission, with no combustion at all.", specs: [["Thrust", "330 kN"], ["Specific impulse", "900 s"], ["Core temperature", "2,700 K"]] },
  ion: { name: "Ion array", does: "Seven Hall thrusters. The push of a sheet of paper, for years.", specs: [["Thrust", "5.4 N"], ["Specific impulse", "3,200 s"], ["Input power", "400 kW"]] },
};

const EXPLODE: Record<PartId, [number, number, number]> = {
  dock: [3.4, 0, 0], command: [2.2, 0, 0], habitat: [1, 0, 0], spine: [0, 0, 0], tanks: [0, 0, 0], radiators: [-0.4, 0, 0], reactor: [-1.5, 0, 0], engine: [-2.8, 0, 0],
};

type Mat = "hull" | "dark" | "metal" | "foil" | "glass" | "glow" | "panel";
const FINISH: Record<Finish, { color: string; metalness: number; roughness: number }> = {
  titanium: { color: "#a9abae", metalness: 0.92, roughness: 0.42 },
  ceramic: { color: "#e6e4de", metalness: 0.04, roughness: 0.5 },
  carbon: { color: "#1b1c1f", metalness: 0.35, roughness: 0.34 },
};
const PLUME: Record<Propulsion, string> = { chemical: "#ff9a5c", nuclear: "#c9b3ff", ion: "#63b8ff" };

function panelTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b4b4b4";
  g.fillRect(0, 0, 512, 512);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 8; y++) {
    let x = 0;
    while (x < 512) {
      const w = 32 + Math.floor(r() * 4) * 32, v = 150 + r() * 80;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 1, y * 64 + 1, w - 2, 62);
      g.strokeStyle = "#383838";
      g.lineWidth = 2;
      g.strokeRect(x, y * 64, w, 64);
      g.fillStyle = "#6a6a6a";
      for (let k = 8; k < w; k += 12) { g.fillRect(x + k, y * 64 + 5, 2, 2); g.fillRect(x + k, y * 64 + 57, 2, 2); }
      x += w;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  t.anisotropy = 8;
  return t;
}

const alongX = (g: THREE.BufferGeometry, x: number, y = 0, z = 0) => g.rotateZ(-Math.PI / 2).translate(x, y, z);
const cyl = (r1: number, r2: number, len: number, x: number, seg = 48, open = false) => alongX(new THREE.CylinderGeometry(r1, r2, len, seg, 1, open), x);
const lathe = (pts: [number, number][], seg = 56) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(-Math.PI / 2);
const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
  const d = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return new THREE.CylinderGeometry(r, r, d.length(), 6).applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
const ringX = (r: number, t: number, x: number) => new THREE.TorusGeometry(r, t, 10, 64).rotateY(Math.PI / 2).translate(x, 0, 0);

interface Entry { mesh: THREE.Mesh; mat: Mat; lines?: THREE.LineSegments }

/** A complete procedural spacecraft. Nose points to +X; about eleven units long. */
export class Ship {
  readonly root = new THREE.Group();
  readonly parts = new Map<PartId, THREE.Group>();
  private entries = new Map<PartId, Entry[]>();
  private lobes: { obj: THREE.Object3D; dir: THREE.Vector3; amount: number }[] = [];
  private mats: Record<Mat, THREE.MeshStandardMaterial>;
  private xray = new Map<PartId, THREE.ShaderMaterial>();
  private line = new Map<PartId, THREE.LineBasicMaterial>();
  private tex = panelTexture();
  private plume: THREE.ShaderMaterial;
  private plumes: THREE.Mesh[] = [];
  private mode: ViewMode = "solid";
  private selected: PartId | null = null;

  constructor(finish: Finish, public propulsion: Propulsion) {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
    this.mats = {
      hull: std({ roughnessMap: this.tex, bumpMap: this.tex, bumpScale: 0.6, side: THREE.DoubleSide }),
      dark: std({ color: "#17181a", metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide }),
      metal: std({ color: "#c4c6c9", metalness: 1, roughness: 0.24 }),
      foil: std({ color: "#b99a63", metalness: 1, roughness: 0.38, bumpMap: this.tex, bumpScale: 1.2 }),
      glass: std({ color: "#05070a", metalness: 0.2, roughness: 0.04, emissive: "#ffcf96", emissiveIntensity: 0.35 }),
      glow: std({ color: "#000", emissive: "#fff", emissiveIntensity: 2.4 }),
      panel: std({ color: "#26282c", metalness: 0.7, roughness: 0.36, emissive: "#ff5a26", emissiveIntensity: 0.006, side: THREE.DoubleSide }),
    };
    this.setFinish(finish);
    this.plume = plumeMaterial(PLUME[propulsion]);
    for (const p of PARTS) {
      const g = new THREE.Group();
      g.name = p.id;
      this.parts.set(p.id, g);
      this.entries.set(p.id, []);
      this.root.add(g);
      this.xray.set(p.id, xrayMaterial());
      this.line.set(p.id, new THREE.LineBasicMaterial({ color: "#c9ccd0", transparent: true, opacity: 0.4 }));
    }
    this.buildStatic();
    this.buildEngine();
  }

  private add(id: PartId, mat: Mat, geos: THREE.BufferGeometry[], parent: THREE.Object3D = this.parts.get(id)!) {
    const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new THREE.Mesh(mergeGeometries(flat), this.mats[mat]);
    [...geos, ...flat].forEach((g) => g.dispose());
    mesh.castShadow = mesh.receiveShadow = mat !== "glow";
    mesh.userData.part = id;
    mesh.renderOrder = 3;
    parent.add(mesh);
    this.entries.get(id)!.push({ mesh, mat });
  }

  private buildStatic() {
    // Docking collar
    this.add("dock", "metal", [ringX(0.42, 0.06, 5.55), cyl(0.36, 0.46, 0.35, 5.3), ringX(0.47, 0.03, 5.15)]);
    this.add("dock", "dark", [cyl(0.3, 0.3, 0.42, 5.32), ...[0, 1, 2].map((k) => new THREE.BoxGeometry(0.3, 0.16, 0.05).translate(5.62, 0.34, 0).rotateX((k * Math.PI * 2) / 3))]);
    // Command module
    this.add("command", "hull", [lathe([[0.48, 5.1], [0.62, 4.95], [0.86, 4.45], [1.0, 3.9], [1.04, 3.55], [1.0, 3.45], [0, 3.45]])]);
    this.add("command", "glass", Array.from({ length: 8 }, (_, k) => new THREE.BoxGeometry(0.34, 0.03, 0.3).rotateZ(-0.4).translate(4.6, 0.815, 0).rotateX((k * Math.PI) / 4)));
    this.add("command", "dark", [ringX(1.03, 0.035, 3.6), ...[0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.3, 0.14, 0.24).translate(3.85, 1.03, 0).rotateX((k * Math.PI) / 2 + 0.78))]);
    // Habitat
    this.add("habitat", "hull", [cyl(1.12, 1.12, 2.3, 2.2, 72), lathe([[0.7, 3.46], [1.12, 3.35]]), lathe([[1.12, 1.05], [0.5, 0.75], [0, 0.75]])]);
    this.add("habitat", "metal", [1.15, 2.2, 3.25].map((x) => ringX(1.13, 0.035, x)));
    this.add("habitat", "glass", Array.from({ length: 20 }, (_, k) => new THREE.BoxGeometry(0.2, 0.03, 0.11).translate(k % 2 ? 2.7 : 1.7, 1.12, 0).rotateX((Math.floor(k / 2) * Math.PI) / 5)));
    this.add("habitat", "dark", Array.from({ length: 6 }, (_, k) => new THREE.BoxGeometry(1.9, 0.07, 0.12).translate(2.2, 1.14, 0).rotateX((k * Math.PI) / 3 + 0.3)));
    // Spine lattice
    const s: THREE.BufferGeometry[] = [], n = 8, x0 = 0.75, x1 = -3.1;
    const at = (k: number, c: number) => new THREE.Vector3(x0 + ((x1 - x0) * k) / n, 0.34 * Math.cos((c * Math.PI) / 2 + Math.PI / 4), 0.34 * Math.sin((c * Math.PI) / 2 + Math.PI / 4));
    for (let c = 0; c < 4; c++) {
      s.push(strut(at(0, c), at(n, c), 0.035));
      for (let k = 0; k < n; k++) s.push(strut(at(k, c), at(k, c + 1), 0.018), strut(at(k, c), at(k + 1, c + 1), 0.018));
    }
    this.add("spine", "metal", s);
    this.add("spine", "dark", [cyl(0.13, 0.13, 3.85, -1.17, 20), ...[0, 1, 2].map((k) => cyl(0.4, 0.4, 0.09, 0.2 - k * 1.5, 24))]);
    // Tanks, each a lobe that separates radially
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4, lobe = new THREE.Group();
      this.parts.get("tanks")!.add(lobe);
      const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      this.lobes.push({ obj: lobe, dir, amount: 1.25 });
      const o = dir.clone().multiplyScalar(0.93);
      const mv = (g: THREE.BufferGeometry) => g.translate(-0.85, o.y, o.z);
      this.add("tanks", "foil", [mv(new THREE.CapsuleGeometry(0.55, 1.35, 12, 40).rotateZ(-Math.PI / 2))], lobe);
      this.add("tanks", "metal", [-0.62, 0, 0.62].map((x) => mv(ringX(0.556, 0.018, x))), lobe);
    }
    // Radiators, four long wings
    for (let k = 0; k < 2; k++) {
      const sgn = k ? -1 : 1, wing = new THREE.Group();
      this.parts.get("radiators")!.add(wing);
      this.lobes.push({ obj: wing, dir: new THREE.Vector3(0, sgn, 0), amount: 1.5 });
      const slabs: THREE.BufferGeometry[] = [], frame: THREE.BufferGeometry[] = [];
      for (let j = 0; j < 7; j++) slabs.push(new THREE.BoxGeometry(1.5, 0.46, 0.025).translate(-2.35 - j * 0.045, sgn * (1.0 + j * 0.5), 0));
      frame.push(strut(new THREE.Vector3(-1.62, sgn * 0.3, 0), new THREE.Vector3(-1.95, sgn * 4.25, 0), 0.03), strut(new THREE.Vector3(-3.08, sgn * 0.3, 0), new THREE.Vector3(-3.4, sgn * 4.25, 0), 0.03));
      for (let j = 0; j < 14; j++) frame.push(new THREE.BoxGeometry(1.46, 0.012, 0.05).translate(-2.35 - j * 0.022, sgn * (0.88 + j * 0.25), 0));
      this.add("radiators", "panel", slabs, wing);
      this.add("radiators", "metal", frame, wing);
    }
    // Shadow shield
    this.add("reactor", "dark", [lathe([[0, -3.05], [0.5, -3.05], [0.86, -3.4], [0.86, -3.52], [0.45, -3.62], [0, -3.62]])]);
    this.add("reactor", "metal", [ringX(0.87, 0.03, -3.46), ...Array.from({ length: 6 }, (_, k) => strut(new THREE.Vector3(-3.55, 0.6, 0), new THREE.Vector3(-3.95, 0.4, 0), 0.03).rotateX((k * Math.PI) / 3))]);
  }

  private buildEngine() {
    const bell = (r: number, len: number, x: number): [number, number][] => Array.from({ length: 14 }, (_, k) => { const t = k / 13; return [r * (0.24 + 0.76 * Math.pow(t, 0.62)), x - t * len]; });
    const plume = (r: number, len: number, x: number, y = 0, z = 0) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.3, len, 32, 1, true).rotateZ(-Math.PI / 2).translate(x - len / 2, y, z), this.plume);
      m.renderOrder = 5;
      m.raycast = () => {};
      this.parts.get("engine")!.add(m);
      this.plumes.push(m);
    };
    if (this.propulsion === "nuclear") {
      this.add("engine", "hull", [cyl(0.42, 0.42, 0.8, -4.3)]);
      this.add("engine", "dark", [lathe(bell(0.86, 1.45, -4.85)), ringX(0.44, 0.05, -4.05), ringX(0.44, 0.05, -4.6)]);
      this.add("engine", "metal", [...Array.from({ length: 10 }, (_, k) => cyl(0.05, 0.05, 0.7, -4.3, 10).translate(0, 0.46, 0).rotateX((k * Math.PI) / 5)), ringX(0.87, 0.025, -6.3), ringX(0.58, 0.018, -5.3)]);
      plume(0.72, 5, -6.2);
    } else if (this.propulsion === "chemical") {
      const spots = [0, 1, 2].map((k) => [0.5 * Math.cos((k * Math.PI * 2) / 3), 0.5 * Math.sin((k * Math.PI * 2) / 3)]);
      this.add("engine", "hull", [cyl(0.55, 0.85, 0.35, -4.1)]);
      this.add("engine", "dark", spots.map(([y, z]) => lathe(bell(0.42, 0.95, -4.65)).translate(0, y, z)));
      this.add("engine", "metal", spots.flatMap(([y, z]) => [cyl(0.15, 0.2, 0.42, -4.46, 20).translate(0, y, z), ringX(0.43, 0.02, -5.6).translate(0, y, z), new THREE.TorusGeometry(0.17, 0.035, 8, 24).translate(-4.45, y * 1.4, z * 1.4)]));
      spots.forEach(([y, z]) => plume(0.36, 4.2, -5.55, y, z));
    } else {
      const spots: [number, number][] = [[0, 0], ...Array.from({ length: 6 }, (_, k) => [0.62 * Math.cos((k * Math.PI) / 3), 0.62 * Math.sin((k * Math.PI) / 3)] as [number, number])];
      this.add("engine", "hull", [cyl(1.0, 1.0, 0.16, -4.1, 6)]);
      this.add("engine", "dark", spots.map(([y, z]) => cyl(0.26, 0.28, 0.36, -4.34, 32).translate(0, y, z)));
      this.add("engine", "metal", spots.flatMap(([y, z]) => [ringX(0.27, 0.02, -4.52).translate(0, y, z), cyl(0.07, 0.07, 0.4, -4.36, 16).translate(0, y, z)]));
      this.add("engine", "glow", spots.map(([y, z]) => ringX(0.17, 0.02, -4.53).translate(0, y, z)));
      this.mats.glow.emissive.set(PLUME.ion);
      spots.forEach(([y, z]) => plume(0.17, 2.6, -4.5, y, z));
    }
  }

  setPropulsion(p: Propulsion) {
    if (p === this.propulsion) return;
    const g = this.parts.get("engine")!;
    for (const e of this.entries.get("engine")!) { e.mesh.geometry.dispose(); e.lines?.geometry.dispose(); }
    for (const m of this.plumes) m.geometry.dispose();
    g.clear();
    this.plumes = [];
    this.entries.set("engine", []);
    this.propulsion = p;
    this.plume.uniforms.uCol.value.set(PLUME[p]);
    this.buildEngine();
    this.setMode(this.mode, this.selected);
  }

  setFinish(f: Finish) {
    const { color, metalness, roughness } = FINISH[f];
    this.mats.hull.color.set(color);
    this.mats.hull.metalness = metalness;
    this.mats.hull.roughness = roughness * 1.4;
  }

  setMode(mode: ViewMode, selected: PartId | null) {
    this.mode = mode;
    this.selected = selected;
    for (const [id, list] of this.entries) {
      const on = selected === id, dim = selected !== null && !on;
      const x = this.xray.get(id)!, l = this.line.get(id)!;
      x.uniforms.uK.value = on ? 2.4 : dim ? 0.4 : 0.9;
      l.opacity = on ? 0.95 : dim ? 0.1 : 0.4;
      for (const e of list) {
        const wire = mode === "wireframe";
        if (wire && !e.lines) {
          e.lines = new THREE.LineSegments(new THREE.EdgesGeometry(e.mesh.geometry, 14), l);
          e.lines.raycast = () => {};
          e.mesh.parent!.add(e.lines);
        }
        if (e.lines) e.lines.visible = wire;
        // Meshes stay raycastable in wireframe: colour writes are what is disabled.
        e.mesh.material = mode === "solid" ? this.mats[e.mat] : mode === "xray" ? x : HIDDEN;
        e.mesh.castShadow = mode === "solid" && e.mat !== "glow";
      }
    }
    for (const p of this.plumes) p.visible = mode === "solid";
  }

  explode(k: number) {
    for (const [id, g] of this.parts) g.position.set(...EXPLODE[id]).multiplyScalar(k);
    for (const l of this.lobes) l.obj.position.copy(l.dir).multiplyScalar(l.amount * k);
  }

  update(time: number, thrust: number) {
    this.plume.uniforms.uTime.value = time;
    this.plume.uniforms.uK.value = thrust;
    this.mats.panel.emissiveIntensity = 0.006 + thrust * 0.02;
  }

  dispose() {
    this.root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose(); });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.xray.forEach((m) => m.dispose());
    this.line.forEach((m) => m.dispose());
    this.plume.dispose();
    this.tex.dispose();
  }
}
const HIDDEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
