"use client";
import { useEffect } from "react";
import { live, useUi } from "@/state/store";

/**
 * Synthesized sound that obeys the medium: air carries the engine, and as
 * density falls only the vibration through the hull remains.
 */
export default function HullAudio() {
  const sound = useUi((s) => s.sound);
  useEffect(() => {
    if (!sound) return;
    const ctx = new AudioContext(), out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0, last = 0; i < d.length; i++) d[i] = (last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02) * 3.5;
    const noise = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true });
    const lp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 80, Q: 0.6 });
    const roar = ctx.createGain(), hum = ctx.createGain();
    const o1 = new OscillatorNode(ctx, { frequency: 41 }), o2 = new OscillatorNode(ctx, { frequency: 61.6 });
    noise.connect(lp).connect(roar).connect(out);
    o1.connect(hum); o2.connect(hum); hum.connect(out);
    noise.start(); o1.start(); o2.start();
    out.gain.setTargetAtTime(0.32, ctx.currentTime, 0.6);
    const id = setInterval(() => {
      const air = Math.min(1, live.density), k = Math.min(1.2, live.thrust), t = ctx.currentTime;
      lp.frequency.setTargetAtTime(70 + 1500 * air + Math.abs(live.velocity) * 6 * air, t, 0.3);
      roar.gain.setTargetAtTime(0.06 + k * (0.12 + 0.8 * air), t, 0.3);
      hum.gain.setTargetAtTime(0.05 + 0.12 * k, t, 0.4);
    }, 120);
    const vis = () => (document.hidden ? ctx.suspend() : ctx.resume());
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", vis);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => ctx.close(), 700);
    };
  }, [sound]);
  return null;
}
