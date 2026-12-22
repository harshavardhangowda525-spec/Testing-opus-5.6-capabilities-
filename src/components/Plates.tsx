"use client";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import Image from "next/image";
import { ROUTES } from "@/lib/routes";
import Stage from "@/three/Stage";
import { live } from "@/state/store";

const PLATES: Record<string, string> = { "/vehicle": "/plates/vehicle.webp", "/system": "/plates/system.webp", "/control": "/plates/chapter-1.webp", "/plan": "/plates/chapter-5.webp" };
const ITEMS = ROUTES.slice(1).map((r) => ({ ...r, src: PLATES[r.href] }));

/** One plane cross-dissolves between plates; pointer and scroll velocity bend the image. */
function Warp({ index }: { index: number }) {
  const tex = useLoader(THREE.TextureLoader, ITEMS.map((i) => i.src));
  const { size } = useThree(), cur = useRef({ from: index, to: index, k: 1 });
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 }, v: { value: 0 }, m: { value: new THREE.Vector2(0.5, 0.5) }, r: { value: 1 }, t: { value: 0 } },
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `varying vec2 u;uniform sampler2D a,b;uniform float k,v,r,t;uniform vec2 m;
vec2 cover(vec2 p){p-=.5;float q=r/1.6;if(q>1.)p.y/=q;else p.x*=q;return p+.5;}
void main(){vec2 p=u;vec2 d=p-m;d.x*=r;float l=exp(-dot(d,d)*9.);p-=(p-m)*l*.16;p.y+=sin(p.x*3.1416)*v*.05;
float w=sin(p.y*7.+t*.4)*.5+sin(p.x*5.-t*.3)*.5;float e=smoothstep(0.,1.,clamp(k*1.6-(1.-p.x)*.6+w*.05,0.,1.));
vec2 pa=cover(p+vec2(e*.18,w*.05*e)),pb=cover(p-vec2((1.-e)*.18,w*.05*(1.-e)));
float s=.004*(abs(v)+l*.6);vec3 A=vec3(texture2D(a,pa+vec2(s,0.)).r,texture2D(a,pa).g,texture2D(a,pa-vec2(s,0.)).b),B=vec3(texture2D(b,pb+vec2(s,0.)).r,texture2D(b,pb).g,texture2D(b,pb-vec2(s,0.)).b);
gl_FragColor=vec4(mix(A,B,e)*.8,1.);}`,
  }), []);
  useEffect(() => () => { mat.dispose(); tex.forEach((x) => x.dispose()); }, [mat, tex]);
  useEffect(() => { const c = cur.current; if (index !== c.to) { c.from = c.to; c.to = index; c.k = 0; } }, [index]);
  useFrame(({ pointer, clock }, dt) => {
    const c = cur.current, u = mat.uniforms;
    c.k = Math.min(1, c.k + dt * 1.25);
    u.a.value = tex[c.from]; u.b.value = tex[c.to]; u.k.value = c.k; u.r.value = size.width / size.height; u.t.value = clock.elapsedTime;
    u.v.value = THREE.MathUtils.damp(u.v.value, THREE.MathUtils.clamp(live.velocity / 30, -1.5, 1.5), 6, dt);
    u.m.value.x = THREE.MathUtils.damp(u.m.value.x, pointer.x / 2 + 0.5, 4, dt);
    u.m.value.y = THREE.MathUtils.damp(u.m.value.y, pointer.y / 2 + 0.5, 4, dt);
  });
  return <mesh material={mat} frustumCulled={false}><planeGeometry args={[2, 2]} /></mesh>;
}

export default function Plates() {
  const [i, setI] = useState(0), [near, setNear] = useState(false), ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "60%" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const still = <Image src={ITEMS[i].src} alt="" fill sizes="100vw" className="object-cover opacity-80" unoptimized />;
  return (
    <section ref={ref} className="relative h-svh overflow-hidden bg-black" aria-label="Instruments">
      {near && <Stage className="absolute inset-0" fallback={still}>{() => <Suspense fallback={null}><Warp index={i} /></Suspense>}</Stage>}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/80 via-black/25 to-transparent" />
      <ul className="relative flex h-full flex-col justify-center px-5 pb-16 md:px-10 md:pb-0">
        {ITEMS.map((r, k) => (
          <li key={r.href}>
            <Link href={r.href} data-cursor={`Open ${r.name.toLowerCase()}`} onPointerEnter={() => setI(k)} onFocus={() => setI(k)} className="cursor-zone flex flex-wrap items-baseline gap-x-6 py-2">
              <span className={`display text-[clamp(3rem,10vw,10rem)] transition-[opacity,transform] duration-700 ease-out-expo ${i === k ? "translate-x-3 md:translate-x-8" : "opacity-45"}`}>{r.name}</span>
              <span className={`text-lg transition-opacity duration-500 ${i === k ? "opacity-100" : "opacity-0 max-md:hidden"}`}>{r.line}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
