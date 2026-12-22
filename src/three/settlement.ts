import * as THREE from "three";

/** Smooth value noise for terrain, evaluated once on the CPU. */
function noise(x: number, z: number): number {
  const h = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
const fbm = (x: number, z: number) => { let s = 0, a = 0.5; for (let k = 0; k < 6; k++) { s += a * noise(x, z); x = x * 2.1 + 5; z = z * 2.1 + 9; a *= 0.5; } return s; };

/** Terrain and instanced structures at the north pole of a sphere of radius R. */
export function buildSettlement(kind: "moon" | "mars", R: number, colors: readonly string[], fine: boolean): { root: THREE.Group; dispose: () => void } {
  const root = new THREE.Group(), trash: { dispose: () => void }[] = [], moon = kind === "moon";
  let seed = moon ? 5 : 23;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const craters = Array.from({ length: moon ? 60 : 26 }, () => { const a = rnd() * 6.28, d = 5.5 + rnd() * 24; return [Math.cos(a) * d, Math.sin(a) * d, 0.4 + Math.pow(rnd(), 3) * 3.4]; });
  const relief = (x: number, z: number) => {
    const d = Math.hypot(x, z), flat = THREE.MathUtils.smoothstep(d, 3.5, 12);
    let h = (fbm(x * 0.35, z * 0.35) - 0.5) * (moon ? 1.7 : 1.3) * flat + (fbm(x * 2.5, z * 2.5) - 0.5) * 0.09;
    if (!moon) h += Math.pow(Math.max(0, fbm(x * 0.13 + 8, z * 0.13) - 0.42), 1.1) * 13 * THREE.MathUtils.smoothstep(d, 9, 20);
    for (const [cx, cz, r] of craters) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1.5) h += r * (q < 1 ? (q * q - 1) * 0.2 + 0.05 * q * q * q : 0.05 * (1 - (q - 1) * 2)); }
    return h * (1 - THREE.MathUtils.smoothstep(d, 26, 33)) - THREE.MathUtils.smoothstep(d, 28, 34) * 0.4;
  };
  const put = (x: number, z: number, h: number) => new THREE.Vector3(x, Math.sqrt(R * R - x * x - z * z), z).normalize().multiplyScalar(R + h);

  const seg = fine ? 260 : 130, g = new THREE.PlaneGeometry(68, 68, seg, seg).rotateX(-Math.PI / 2);
  const P = g.attributes.position as THREE.BufferAttribute, C = new Float32Array(P.count * 3), [a, b, c] = colors.map((s) => new THREE.Color(s)), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    // Denser vertices near the camera
    const u = P.getX(i) / 34, w = P.getZ(i) / 34, x = Math.sign(u) * Math.pow(Math.abs(u), 1.6) * 34, z = Math.sign(w) * Math.pow(Math.abs(w), 1.6) * 34;
    const v = put(x, z, relief(x, z));
    P.setXYZ(i, v.x, v.y, v.z);
    const m = fbm(x * 0.5 + 3, z * 0.5);
    t.copy(a).lerp(b, THREE.MathUtils.smoothstep(m, 0.3, 0.6)).lerp(c, THREE.MathUtils.smoothstep(m, 0.55, 0.8) * 0.5).multiplyScalar(0.75 + fbm(x * 4, z * 4) * 0.5);
    C.set([t.r, t.g, t.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(C, 3));
  g.computeVertexNormals();
  const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.03 });
  const ground = new THREE.Mesh(g, gm);
  ground.receiveShadow = true;
  ground.castShadow = true;
  ground.renderOrder = 3;
  root.add(ground);
  trash.push(g, gm);

  const M = {
    shell: new THREE.MeshStandardMaterial({ color: moon ? "#b9b7b2" : "#cfc4b8", roughness: 0.62, metalness: 0.1, envMapIntensity: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: "#4a4c52", roughness: 0.6, metalness: 0.35, envMapIntensity: 0.5 }),
    light: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd9a3").multiplyScalar(1.6) }),
    glass: new THREE.MeshStandardMaterial({ color: "#59483c", roughness: 0.16, metalness: 0.45, envMapIntensity: 0.7, emissive: moon ? "#ffe2b8" : "#ffc98a", emissiveIntensity: moon ? 0.2 : 0.07 }),
  };
  trash.push(...Object.values(M));
  type Put = { x: number; z: number; s?: [number, number, number]; ry?: number; h?: number };
  const up = new THREE.Vector3(0, 1, 0);
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Put[]) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion();
    list.forEach((o, i) => {
      const p = put(o.x, o.z, relief(o.x, o.z) + (o.h ?? 0));
      q.setFromUnitVectors(up, p.clone().normalize()).multiply(qy.setFromAxisAngle(up, o.ry ?? 0));
      m.compose(p, q, new THREE.Vector3(...(o.s ?? [1, 1, 1])));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = mesh.receiveShadow = mat !== M.light;
    mesh.renderOrder = 3;
    root.add(mesh);
    trash.push(geo, mesh);
  };

  const dome = new THREE.SphereGeometry(1, 40, 18, 0, 6.2832, 0, Math.PI / 2);
  const ring = new THREE.CylinderGeometry(1.05, 1.1, 0.14, 40);
  const domes: Put[] = moon
    ? [[-1.6, -2.4, 0.75], [-3.1, -3.3, 0.5], [-0.2, -3.6, 0.55], [-2.2, -4.8, 0.62], [1.2, -4.9, 0.4]].map(([x, z, r]) => ({ x, z, s: [r, r * 0.72, r] }))
    : [[-1.8, -3, 1.15], [-4, -4.4, 0.8], [0.5, -4.8, 0.85], [-1.9, -6.2, 1], [2.6, -6.4, 0.7], [-5.4, -6.8, 0.7], [0.4, -8.2, 0.6], [4.6, -8.6, 0.8]].map(([x, z, r]) => ({ x, z, s: [r, r * 0.66, r] }));
  inst(dome, moon ? M.shell : M.glass, domes);
  inst(ring, M.dark, domes.map((d) => ({ ...d, s: [d.s![0], 1, d.s![2]] })));
  // Pressurized tunnels link neighbouring domes
  const tubes: Put[] = domes.slice(1).map((d, i) => { const o = domes[i >> 1]; return { x: (d.x + o.x) / 2, z: (d.z + o.z) / 2, s: [Math.hypot(d.x - o.x, d.z - o.z), 1, 1], ry: -Math.atan2(d.z - o.z, d.x - o.x), h: 0.05 }; });
  inst(new THREE.CylinderGeometry(0.11, 0.11, 1, 14).rotateZ(Math.PI / 2), M.shell, tubes);
  // Solar field on the Moon, greenhouses on Mars
  const rows: Put[] = [];
  if (moon) {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) rows.push({ x: 2.6 + i * 0.62, z: -5.6 - j * 1.15, h: 0.55, ry: 0.35 });
    inst(new THREE.BoxGeometry(0.5, 0.95, 0.03), M.dark, rows);
    inst(new THREE.CylinderGeometry(0.015, 0.02, 0.6, 6), M.shell, rows.map((r) => ({ ...r, h: 0.12 })));
  } else {
    for (let i = 0; i < 6; i++) rows.push({ x: 3 + i * 0.8, z: -3.6, ry: Math.PI / 2 });
    inst(new THREE.CylinderGeometry(0.3, 0.3, 2.2, 24, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), M.glass, rows);
  }
  // Landing pad with perimeter lights
  inst(new THREE.CylinderGeometry(1.25, 1.35, 0.06, 56), M.dark, [{ x: 2, z: -1 }]);
  inst(new THREE.SphereGeometry(0.022, 8, 6), M.light, [
    ...Array.from({ length: 20 }, (_, k) => ({ x: 2 + Math.cos((k * Math.PI) / 10) * 1.2, z: -1 + Math.sin((k * Math.PI) / 10) * 1.2, h: 0.05 })),
    ...domes.flatMap((d) => Array.from({ length: 10 }, (_, k) => ({ x: d.x + Math.cos(k * 0.628) * d.s![0] * 1.07, z: d.z + Math.sin(k * 0.628) * d.s![2] * 1.07, h: 0.1 }))),
    ...Array.from({ length: 14 }, (_, k) => ({ x: 1.6 - k * 0.32, z: 0.4 - Math.sin(k * 0.3) * 0.5 - k * 0.12, h: 0.02 })),
  ]);
  inst(new THREE.CylinderGeometry(0.012, 0.03, 2.6, 6), M.shell, [{ x: -3.9, z: -2.2, h: 1.2 }, { x: 1.4, z: -6.2, h: 1.2 }]);
  inst(new THREE.DodecahedronGeometry(1, 0), gm, Array.from({ length: fine ? 320 : 120 }, () => { const an = rnd() * 6.28, d = 1.5 + rnd() * 17, s = 0.015 + Math.pow(rnd(), 5) * 0.2; return { x: Math.cos(an) * d, z: Math.sin(an) * d, s: [s, s * 0.7, s * 1.2] as [number, number, number], ry: an * 9 }; }));
  return { root, dispose: () => trash.forEach((d) => d.dispose()) };
}
