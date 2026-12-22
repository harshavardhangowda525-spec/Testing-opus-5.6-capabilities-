"use client";
import { useEffect, useRef, useState } from "react";
import type { AscentParams, Flight } from "@/sim/ascent";

/** Solves flights off the main thread. The newest request always wins. */
export function useFlight(params: AscentParams | null): Flight | null {
  const [flight, setFlight] = useState<Flight | null>(null);
  const worker = useRef<Worker | null>(null), id = useRef(0);
  useEffect(() => {
    const w = (worker.current = new Worker(new URL("../sim/ascent.worker.ts", import.meta.url), { type: "module" }));
    w.onmessage = (e: MessageEvent<{ id: number; flight: Flight }>) => { if (e.data.id === id.current) setFlight(e.data.flight); };
    return () => w.terminate();
  }, []);
  const payload = params?.payloadT, out = params?.engineOutAt;
  useEffect(() => {
    id.current++;
    if (payload === undefined || out === undefined) setFlight(null);
    else worker.current?.postMessage({ id: id.current, params: { payloadT: payload, engineOutAt: out } });
  }, [payload, out]);
  return flight;
}
