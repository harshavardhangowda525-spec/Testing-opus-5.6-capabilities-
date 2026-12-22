import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_PLAN, type Plan, type Propulsion } from "@/lib/mission";
import type { BodyId } from "@/lib/bodies";
import type { Finish } from "@/three/ship";

export type Tier = "low" | "mid" | "high";

interface Ui {
  palette: boolean;
  menu: boolean;
  sound: boolean;
  chapter: number;
  introDone: boolean;
  set: (p: Partial<Omit<Ui, "set">>) => void;
}
export const useUi = create<Ui>((set) => ({ palette: false, menu: false, sound: false, chapter: 0, introDone: false, set }));

/** A message in flight: it arrives after the true one-way light time. */
export interface Signal { id: number; text: string; to: BodyId; sent: number; arrives: number; km: number }

interface Saved {
  finish: Finish;
  propulsion: Propulsion;
  plan: Plan;
  signals: Signal[];
  setFinish: (f: Finish) => void;
  setPropulsion: (p: Propulsion) => void;
  setPlan: (p: Partial<Plan>) => void;
  resetPlan: () => void;
  addSignal: (s: Signal) => void;
  clearSignals: () => void;
}
export const useSaved = create<Saved>()(
  persist(
    (set) => ({
      finish: "titanium", propulsion: "nuclear", plan: DEFAULT_PLAN, signals: [],
      setFinish: (finish) => set({ finish }),
      // The hangar and the planner describe the same ship, so propulsion is shared.
      setPropulsion: (propulsion) => set((s) => ({ propulsion, plan: { ...s.plan, propulsion } })),
      setPlan: (p) => set((s) => ({ plan: { ...s.plan, ...p }, propulsion: p.propulsion ?? s.propulsion })),
      resetPlan: () => set((s) => ({ plan: { ...DEFAULT_PLAN, propulsion: s.propulsion } })),
      addSignal: (g) => set((s) => ({ signals: [g, ...s.signals].slice(0, 6) })),
      clearSignals: () => set({ signals: [] }),
    }),
    { name: "aether", version: 1, skipHydration: true },
  ),
);

/** Per-frame values that must never trigger a React render. */
export const live = { progress: 0, velocity: 0, density: 1, thrust: 0 };
