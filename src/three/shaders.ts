import * as THREE from "three";
import type { Tier } from "@/state/store";

const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<OCT;i++){s+=a*vn(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float crater(vec3 p){vec3 i=floor(p),f=fract(p);float d=0.;
for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);float k=h31(i+g);
vec3 o=vec3(k,h31(i+g+7.),h31(i+g+13.));float r=length(g+o-f)/(.18+.42*k*k);
d+=smoothstep(1.,.75,r)*-(1.-r*r*.8)*.6+smoothstep(.16,.0,abs(r-1.))*.35;}return d;}
`;

const TIER_OCT: Record<Tier, number> = { low: 4, mid: 6, high: 8 };

/** Procedural surface: 0 ocean world, 1 cratered, 2 desert, 3 banded giant, 4 ice giant, 9 star. */
export function planetMaterial(kind: number, colors: readonly string[], tier: Tier, sun: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    defines: { OCT: TIER_OCT[tier], KIND: kind },
    uniforms: {
      uSun: { value: sun }, uTime: { value: 0 },
      uA: { value: new THREE.Color(colors[0]) }, uB: { value: new THREE.Color(colors[1]) }, uC: { value: new THREE.Color(colors[2]) },
    },
    vertexShader: /* glsl */ `varying vec3 vO,vN,vW;void main(){vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);
vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: /* glsl */ `varying vec3 vO,vN,vW;uniform vec3 uSun,uA,uB,uC;uniform float uTime;${NOISE}
vec3 bump(vec3 n,float h,float k){vec3 dx=dFdx(vW),dy=dFdy(vW);vec3 a=cross(dy,n),b=cross(n,dx);float det=dot(dx,a);
vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(det)*n-k*g);}
void main(){vec3 p=vO,n=normalize(vN),V=normalize(cameraPosition-vW);vec3 col;float spec=0.;vec3 emit=vec3(0.);float scale=length(vW-(vW-vN));
#if KIND==9
float f=fbm(p*9.+uTime*.05);float mu=max(dot(n,V),0.);col=mix(uC,uA,pow(mu,.55))*(1.1+f*1.1);gl_FragColor=vec4(col*1.6,1.);
#else
float ndl0=dot(n,uSun);
#if KIND==0
float w=fbm(p*2.1+fbm(p*3.7)*.9);float h=w+.12*fbm(p*16.);float land=smoothstep(.565,.6,h);
float lat=abs(p.y);vec3 g=mix(uB,uC,smoothstep(.45,.62,fbm(p*5.+3.)+(.28-abs(lat-.35))*.4));g=mix(g,g*.55,fbm(p*34.));
vec3 sea=mix(uA*.55,uA*1.25,smoothstep(.42,.58,h));col=mix(sea,g,land);
float ice=smoothstep(.82,.88,lat+.09*fbm(p*9.));col=mix(col,vec3(.86,.9,.94),ice);
vec3 q=p*3.2+vec3(uTime*.004,0.,0.);float cw=fbm(q+1.6*vec3(fbm(q*1.3+2.),fbm(q*1.3+8.),fbm(q*1.3+5.)));
float cl=smoothstep(.5,.78,cw+.13*fbm(p*24.));
n=bump(n,h*land*.02+cl*.03,14.);spec=(1.-land)*(1.-cl)*(1.-ice);col=mix(col,vec3(.93),cl*.94);
float city=smoothstep(.62,.8,fbm(p*42.))*smoothstep(.5,.7,fbm(p*9.+4.))*land*(1.-cl);emit=vec3(1.,.62,.28)*city*smoothstep(.05,-.12,ndl0)*.9;
#elif KIND==1
float m=fbm(p*2.2);float c=crater(p*5.)+.5*crater(p*13.)+.25*crater(p*31.);float d=fbm(p*30.);
col=mix(uA,uB,smoothstep(.36,.6,m));col=mix(col,uC,smoothstep(.1,.5,c)*.6);col*=.8+.4*d;n=bump(n,c*.03+d*.01,16.);
#elif KIND==2
float m=fbm(p*2.4+fbm(p*4.)*.7);float d=fbm(p*22.);float c=crater(p*8.)*.6;
float rift=smoothstep(.06,.0,abs(p.y+.08+.09*(fbm(p*5.)-.5)))*smoothstep(.2,.8,p.x+.3);
col=mix(uA,uB,smoothstep(.34,.56,m));col=mix(col,uC,smoothstep(.55,.72,m+.1*d));col*=(.78+.42*d)*(1.-.45*rift);
col=mix(col,vec3(.9,.87,.84),smoothstep(.9,.93,abs(p.y)+.05*d));n=bump(n,m*.05+c*.02+d*.01-rift*.03,14.);
#elif KIND==3
float t=fbm(p*vec3(3.,9.,3.)+uTime*.01);float b=p.y*13.+t*1.7;float s=.5+.5*sin(b);float s2=.5+.5*sin(b*2.7+1.3);
col=mix(uA,uB,s);col=mix(col,uC,s2*.55);col*=.86+.28*fbm(p*vec3(7.,46.,7.));
#else
col=mix(uA,uB,.5+.5*sin(p.y*5.+fbm(p*3.)*1.4));col=mix(col,uC,smoothstep(.55,.95,abs(p.y))*.5);
#endif
float ndl=dot(n,uSun);float lit=smoothstep(-.05,.25,ndl0)*max(ndl,0.);
vec3 warm=mix(vec3(1.,.5,.26),vec3(1.),smoothstep(0.,.35,ndl0));
vec3 c2=col*warm*lit*1.25+col*.005;vec3 H=normalize(uSun+V);c2+=spec*pow(max(dot(n,H),0.),70.)*lit*1.4*warm;
gl_FragColor=vec4(c2+emit,1.);
#endif
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

/** Single-scattering atmosphere, ray-marched in a shell. Drawn after the planet, before ships. */
export function atmosphereMaterial(center: THREE.Vector3, radius: number, thickness: number, beta: [number, number, number], sun: THREE.Vector3, tier: Tier, strength = 1) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    defines: { STEPS: tier === "low" ? 6 : tier === "mid" ? 9 : 14 },
    uniforms: { uC: { value: center }, uR: { value: radius }, uT: { value: thickness }, uB: { value: new THREE.Vector3(...beta) }, uSun: { value: sun }, uK: { value: strength } },
    vertexShader: `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: /* glsl */ `varying vec3 vW;uniform vec3 uC,uB,uSun;uniform float uR,uT,uK;
vec2 hit(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
void main(){vec3 o=cameraPosition-uC,d=normalize(vW-cameraPosition);vec2 a=hit(o,d,uR+uT),g=hit(o,d,uR);
float t0=max(a.x,0.),t1=a.y;if(g.x>0.&&g.x<1e8)t1=min(t1,g.x);if(t1<=t0)discard;
float H=uT*.22,ds=(t1-t0)/float(STEPS);vec3 sum=vec3(0.);float od=0.,mie=0.;
for(int i=0;i<STEPS;i++){vec3 p=o+d*(t0+(float(i)+.5)*ds);float r=length(p),mu=dot(p/r,uSun);float den=exp(-(r-uR)/H)*ds/uT;od+=den;
float path=1./(max(mu,0.)+.09+.02*exp(-8.*mu));float sod=exp(-(r-uR)/H)*path*.32;
float sh=smoothstep(-.16,.1,mu);vec3 tr=exp(-uB*(od*.55+sod*2.4));sum+=den*tr*sh;mie+=den*sh*exp(-(od+sod*3.));}
float c=dot(d,uSun);float ray=.75*(1.+c*c);float hg=.35/pow(1.42-1.18*c,1.5);
vec3 col=sum*uB*ray*.85+vec3(1.,.72,.48)*mie*hg*.16;col=col/(1.+.45*max(col.r,max(col.g,col.b)));if(g.x>0.&&g.x<1e8)col*=.5;gl_FragColor=vec4(col*uK,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

/** Sun disc with soft volumetric shafts; planets occlude it through the depth buffer. */
export function sunGlowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uK: { value: 1 } },
    vertexShader: `varying vec2 vU;void main(){vU=uv*2.-1.;vec4 c=modelViewMatrix*vec4(0,0,0,1);c.xy+=position.xy*vec2(length(modelMatrix[0].xyz));gl_Position=projectionMatrix*c;}`,
    fragmentShader: `varying vec2 vU;uniform float uTime,uK;
float h(float n){return fract(sin(n)*43758.5);}float n1(float x){float i=floor(x);return mix(h(i),h(i+1.),smoothstep(0.,1.,fract(x)));}
void main(){float r=length(vU);if(r>1.)discard;float a=atan(vU.y,vU.x)+3.1416;float fade=pow(1.-r,2.2);
float shafts=n1(a*9.+uTime*.05)*n1(a*21.-uTime*.03+40.);float core=smoothstep(.034,.026,r)*3.;
float g=.012/(r*r+.012)*fade+shafts*.2*fade*fade+core;gl_FragColor=vec4(vec3(1.,.93,.82)*g*uK,1.);}`,
  });
}

export function plumeMaterial(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uCol: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `varying vec2 vU;varying vec3 vN,vV;uniform float uTime,uK;uniform vec3 uCol;
void main(){float x=1.-vU.y;float f=abs(dot(normalize(vN),normalize(vV)));float body=pow(f,2.2)*pow(1.-x,2.4);
float sh=.75+.25*sin(x*46.-uTime*26.)*exp(-x*5.);vec3 c=mix(uCol,vec3(1.),pow(1.-x,7.)*f);gl_FragColor=vec4(c*body*sh*uK*1.3,1.);}`,
  });
}

export function xrayMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uK: { value: 0.5 } },
    vertexShader: `varying vec3 vN,vV;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `varying vec3 vN,vV;uniform float uK;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(vec3(.74,.84,.92)*(pow(f,2.6)*.95+.035)*uK,1.);}`,
  });
}

export function starField(count: number, radius: number): THREE.Points {
  const pos = new Float32Array(count * 3), mag = new Float32Array(count), tint = new Float32Array(count);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    // A third of the stars gather in a tilted band.
    let y = rnd() * 2 - 1;
    if (i % 3 === 0) y = (rnd() + rnd() + rnd() - 1.5) * 0.24;
    const a = rnd() * Math.PI * 2, q = Math.sqrt(1 - y * y);
    const v = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q).applyAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), 0.9).multiplyScalar(radius);
    pos.set([v.x, v.y, v.z], i * 3);
    mag[i] = Math.pow(rnd(), 7);
    tint[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aM", new THREE.BufferAttribute(mag, 1));
  g.setAttribute("aT", new THREE.BufferAttribute(tint, 1));
  const m = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uDpr: { value: 1 }, uK: { value: 1 } },
    vertexShader: `attribute float aM,aT;uniform float uDpr;varying float vM;varying vec3 vC;void main(){vM=.25+aM*1.4;vC=mix(vec3(.72,.82,1.),vec3(1.,.86,.7),aT);
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=(1.1+aM*2.6)*uDpr;}`,
    fragmentShader: `varying float vM;varying vec3 vC;uniform float uK;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*vM*smoothstep(.5,.1,r)*uK,1.);}`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = -10;
  return p;
}
