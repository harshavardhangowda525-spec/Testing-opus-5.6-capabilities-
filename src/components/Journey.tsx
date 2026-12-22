"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAPTERS, onAction } from "@/lib/routes";
import { live, useUi } from "@/state/store";
import Magnetic from "./Magnetic";
import { lockScroll, scrollToY } from "./Shell";

const JourneyStage = dynamic(() => import("./JourneyStage"), { ssr: false });
const Plates = dynamic(() => import("./Plates"), { ssr: false, loading: () => <div className="h-svh" /> });
gsap.registerPlugin(ScrollTrigger);

const Lines = ({ children }: { children: string[] }) => children.map((l) => <span key={l} className="mask-line"><span data-line className="block">{l}</span></span>);

export default function Journey() {
  const drive = useRef({ u: 0 }).current;
  const root = useRef<HTMLElement>(null), intro = useRef<gsap.core.Timeline | null>(null);
  const [playing, setPlaying] = useState(false), [ready, setReady] = useState(false);
  const chapter = useUi((s) => s.chapter);

  const play = useCallback(() => {
    intro.current?.kill();
    scrollToY(0, true);
    lockScroll(true);
    setPlaying(true);
    drive.u = -1;
    const end = () => { lockScroll(false); setPlaying(false); sessionStorage.setItem("aether-intro", "1"); useUi.getState().set({ introDone: true }); ScrollTrigger.refresh(); };
    intro.current = gsap.timeline({ onComplete: end })
      .to(drive, { u: 0, duration: 7, ease: "power2.inOut" }, 0)
      .fromTo("[data-glyph]", { yPercent: 112 }, { yPercent: 0, duration: 1.5, ease: "expo.out", stagger: { each: 0.09, from: "center" } }, 4.1)
      .fromTo("[data-hero]", { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.12 }, 5.6);
  }, [drive]);

  // The introduction starts once the scene can draw, and only once per visit.
  useEffect(() => {
    if (!ready) return;
    const skip = sessionStorage.getItem("aether-intro") || matchMedia("(prefers-reduced-motion: reduce)").matches || scrollY > 40 || location.search.includes("skip");
    if (skip) useUi.getState().set({ introDone: true });
    else play();
    const off = onAction((a) => a === "replay-intro" && play());
    return () => { off(); intro.current?.kill(); lockScroll(false); };
  }, [ready, play]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const el = root.current!;
      ScrollTrigger.create({
        trigger: el, start: "top top", end: "bottom bottom",
        onUpdate: (s) => {
          if (intro.current?.isActive()) return;
          drive.u = s.progress * 5;
          live.progress = s.progress;
          const c = Math.round(drive.u);
          if (useUi.getState().chapter !== c) useUi.getState().set({ chapter: c });
        },
      });
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Each chapter enters and leaves in its own manner; all are scrubbed, so all reverse.
      const enter: gsap.TweenVars[] = [
        {},
        { yPercent: 105, rotate: 4, transformOrigin: "0% 100%", stagger: 0.12 },
        { xPercent: -30, opacity: 0, fontStretch: "62%", stagger: 0.1 },
        { opacity: 0, letterSpacing: "0.35em", stagger: 0.1 },
        { yPercent: 105, stagger: -0.12 },
        { opacity: 0, rotateX: -70, transformPerspective: 700, transformOrigin: "50% 100%", stagger: 0.12 },
      ];
      gsap.utils.toArray<HTMLElement>("[data-chapter]").forEach((sec, i) => {
        const lines = sec.querySelectorAll("[data-line]"), body = sec.querySelectorAll("[data-body]");
        if (i > 0) {
          const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top 62%", end: "top 8%", scrub: still ? true : 0.4 } });
          if (still) tl.from([lines, body], { opacity: 0 });
          else tl.from(lines, { ...enter[i], ease: "power2.out", duration: 1 }).from(body, { opacity: 0, y: 24, duration: 0.6 }, 0.5);
        }
        if (i < 5) gsap.fromTo(sec.querySelector("[data-hold]"), { opacity: 1 }, { opacity: 0, ease: "none", immediateRender: false, scrollTrigger: { trigger: sec, start: "top -12%", end: "top -46%", scrub: true } });
      });
    }, root);
    return () => { ctx.revert(); useUi.getState().set({ chapter: 0 }); live.progress = 0; live.thrust = 0; };
  }, [drive]);

  return (
    <main>
      <div className="fixed inset-0" data-journey-canvas><JourneyStage drive={drive} onReady={() => setReady(true)} /></div>
      {playing && <button autoFocus className="btn glass fixed bottom-24 right-5 z-[55] md:bottom-8 md:right-8" onClick={() => intro.current?.progress(1)}>Skip introduction</button>}

      {/* Six sections, five intervals: section k is centred exactly when the camera reaches pose k. */}
      <section ref={root} id="journey" className="relative" aria-label="Earth to Mars">
        <article data-chapter className="h-svh md:mb-[60svh] mb-[40svh]">
          <div data-hold className="hero-scrim flex h-full flex-col justify-end px-5 pb-28 md:px-10 md:pb-8">
            <div className="mb-3 flex flex-col gap-5 md:mb-5 md:flex-row md:items-end md:justify-between">
              <p data-hero className="max-w-[19ch] text-2xl leading-tight md:text-[2rem]">We build what stands between worlds.</p>
              <div data-hero className="flex gap-3">
                <Magnetic><Link href="/vehicle" className="btn btn-solid">See the ship</Link></Magnetic>
                <Magnetic><Link href="/plan" className="btn btn-line">Plan a mission</Link></Magnetic>
              </div>
            </div>
            <h1 aria-label="AETHER" className="display flex justify-between text-[17.2vw] font-semibold !leading-[0.78] !tracking-[-0.05em]">
              {[..."AETHER"].map((c, i) => <span key={i} aria-hidden className="overflow-clip pb-[0.02em] pt-[0.06em]"><span data-glyph className="block">{c}</span></span>)}
            </h1>
          </div>
        </article>

        <Chapter side="left" title={["Ninety seconds", "of weather"]} body="Below forty kilometres, air is the enemy. Meridian throttles back through peak pressure, then leaves it all behind." />
        <Chapter side="right" title={["Falling", "around", "the Earth"]} body="At 7.8 kilometres a second the ground curves away as fast as you drop. Here ships meet, refuel and turn outward." link={["/control", "Fly this ascent"]} />
        <Chapter side="left" title={["Then nothing,", "for months"]} body="No air, no horizon, no sound. A nuclear engine burns for forty minutes and the rest is patience." link={["/system", "See the distance"]} />
        <Chapter side="right" low title={["A harbour", "at the pole"]} body="Shackleton Station works in near-permanent sunlight, melting ancient ice into propellant for everyone passing through." />
        <Chapter side="left" low title={["Stay", "a while"]} body="Tharsis has eight domes, six greenhouses and a sunset that turns blue. The first of its residents never plan to leave." link={["/plan", "Plan your arrival"]} />
      </section>
      <Plates />
      <footer className="relative flex flex-wrap items-end justify-between gap-6 bg-black px-5 pb-28 pt-16 md:px-10 md:pb-10">
        <p className="soft max-w-md text-sm">AETHER is a fictional company. Orbital positions are computed from published elements. Vehicles, missions and performance figures are illustrative.</p>
        <button className="btn btn-line" onClick={() => scrollToY(0)}>Return to Earth</button>
      </footer>
      <p className="sr-only" aria-live="polite">{CHAPTERS[chapter]}</p>
    </main>
  );
}

function Chapter({ title, body, side, low, link }: { title: string[]; body: string; side: "left" | "right"; low?: boolean; link?: [string, string] }) {
  return (
    <article data-chapter className={`h-svh [&:not(:last-child)]:mb-[40svh] md:[&:not(:last-child)]:mb-[60svh]`}>
      <div data-hold className={`flex h-full flex-col px-5 pb-32 md:px-10 md:pb-16 ${low ? "justify-end md:justify-start md:pt-36" : "justify-end md:justify-center"} ${side === "right" ? "md:items-end md:text-right" : ""}`}>
        <h2 className="display text-[clamp(2.9rem,6.6vw,8rem)]"><Lines>{title}</Lines></h2>
        <p data-body className="mt-5 max-w-[42ch] text-[1.05rem] text-platinum/90 md:mt-7">{body}</p>
        {link && <div data-body className="mt-6"><Magnetic><Link href={link[0]} className="btn btn-line">{link[1]}</Link></Magnetic></div>}
      </div>
    </article>
  );
}
