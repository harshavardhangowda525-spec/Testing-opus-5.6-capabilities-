"use client";
import Image from "next/image";
import { useEffect } from "react";
import Stage from "@/three/Stage";
import JourneyScene from "@/three/JourneyScene";
import { useUi } from "@/state/store";

const Ready = ({ fn }: { fn: () => void }) => { useEffect(fn, [fn]); return null; };

function Still({ onReady }: { onReady: () => void }) {
  const chapter = useUi((s) => s.chapter);
  return <><Ready fn={onReady} /><Image key={chapter} src={`/plates/chapter-${chapter}.webp`} alt="" fill sizes="100vw" className="object-cover" unoptimized /></>;
}

export default function JourneyStage({ drive, onReady }: { drive: { u: number }; onReady: () => void }) {
  return (
    <Stage className="h-full" far={9000} near={0.3} fov={34} env={0.32} exposure={1.05} shadows fallback={<Still onReady={onReady} />}>
      {(tier) => <><JourneyScene tier={tier} drive={drive} /><Ready fn={onReady} /></>}
    </Stage>
  );
}
