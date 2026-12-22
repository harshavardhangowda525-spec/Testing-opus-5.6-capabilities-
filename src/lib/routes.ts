export const ROUTES = [
  { href: "/", name: "Journey", line: "Earth to Mars, in one scroll" },
  { href: "/vehicle", name: "Vehicle", line: "Take the ship apart" },
  { href: "/system", name: "System", line: "The planets, where they are today" },
  { href: "/control", name: "Control", line: "Fly an ascent, then rewind it" },
  { href: "/plan", name: "Plan", line: "Configure your own mission" },
] as const;

export const CHAPTERS = ["Departure", "Atmosphere", "Low orbit", "Deep space", "Moon", "Mars"] as const;

/** Page-specific actions exposed to the navigation and command palette. */
export const AETHER_EVENT = "aether:action";
export type Action = "toggle-run" | "reset" | "explode" | "replay-intro";
export const act = (a: Action) => dispatchEvent(new CustomEvent<Action>(AETHER_EVENT, { detail: a }));
export function onAction(fn: (a: Action) => void) {
  const h = (e: Event) => fn((e as CustomEvent<Action>).detail);
  addEventListener(AETHER_EVENT, h);
  return () => removeEventListener(AETHER_EVENT, h);
}
