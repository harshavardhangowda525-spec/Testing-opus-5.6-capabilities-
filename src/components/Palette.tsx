"use client";
import { AnimatePresence, motion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { act, CHAPTERS, ROUTES } from "@/lib/routes";
import { useSaved, useUi } from "@/state/store";
import { goChapter } from "./Nav";
import { useDialog } from "./useDialog";

interface Cmd { name: string; hint: string; run: () => void }

export default function Palette() {
  const { palette, sound, set } = useUi();
  const close = useCallback(() => set({ palette: false }), [set]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); set({ palette: !useUi.getState().palette, menu: false }); } };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [set]);
  return <AnimatePresence>{palette && <Panel close={close} sound={sound} />}</AnimatePresence>;
}

function Panel({ close, sound }: { close: () => void; sound: boolean }) {
  const router = useRouter(), path = usePathname(), [q, setQ] = useState(""), [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, close);
  const all = useMemo<Cmd[]>(() => {
    const { setFinish, setPropulsion } = useSaved.getState();
    return [
      ...ROUTES.map((r) => ({ name: r.name, hint: r.line, run: () => router.push(r.href) })),
      ...(path === "/" ? CHAPTERS.map((c, k) => ({ name: `Go to ${c}`, hint: "Chapter", run: () => goChapter(k) })) : []),
      ...(path === "/" ? [{ name: "Replay introduction", hint: "Journey", run: () => act("replay-intro") }] : []),
      ...(path === "/system" || path === "/control" ? [{ name: "Pause or resume", hint: "Simulation", run: () => act("toggle-run") }, { name: "Reset simulation", hint: "Simulation", run: () => act("reset") }] : []),
      ...(path === "/vehicle" ? [{ name: "Open or close hull", hint: "Vehicle", run: () => act("explode") }] : []),
      { name: sound ? "Turn sound off" : "Turn sound on", hint: "Hull audio", run: () => useUi.getState().set({ sound: !sound }) },
      ...(["titanium", "ceramic", "carbon"] as const).map((f) => ({ name: `Finish: ${f}`, hint: "Applies everywhere", run: () => setFinish(f) })),
      ...([["chemical", "methalox"], ["nuclear", "nuclear thermal"], ["ion", "ion"]] as const).map(([p, n]) => ({ name: `Engine: ${n}`, hint: "Applies everywhere", run: () => setPropulsion(p) })),
    ];
  }, [router, path, sound]);
  const list = all.filter((c) => `${c.name} ${c.hint}`.toLowerCase().includes(q.trim().toLowerCase()));
  const sel = Math.min(i, list.length - 1);
  const run = (c?: Cmd) => { if (!c) return; close(); c.run(); };
  useEffect(() => { document.getElementById(`cmd-${sel}`)?.scrollIntoView({ block: "nearest" }); }, [sel]);
  return (
    <motion.div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-[12svh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={close}>
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Command palette" data-lenis-prevent className="glass w-full max-w-xl overflow-hidden rounded-2xl !bg-[#0d0e11]/90" initial={{ y: -14, scale: 0.98 }} animate={{ y: 0, scale: 1 }} onClick={(e) => e.stopPropagation()}>
        <input autoFocus role="combobox" aria-expanded aria-controls="cmds" aria-activedescendant={list.length ? `cmd-${sel}` : undefined} aria-label="Search commands" placeholder="Go somewhere, change something" value={q}
          className="w-full border-b border-line bg-transparent px-6 py-5 text-lg outline-none placeholder:text-silver"
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((sel + 1) % Math.max(1, list.length)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((sel - 1 + list.length) % Math.max(1, list.length)); }
            if (e.key === "Enter") { e.preventDefault(); run(list[sel]); }
          }} />
        <ul id="cmds" role="listbox" aria-label="Commands" className="max-h-[50svh] overflow-y-auto p-2">
          {list.map((c, k) => (
            <li key={c.name} id={`cmd-${k}`} role="option" aria-selected={k === sel} onPointerMove={() => setI(k)} onClick={() => run(c)} className="flex min-h-11 items-center justify-between gap-4 rounded-lg px-4 aria-selected:bg-white/10">
              <span>{c.name}</span><span className="soft truncate text-sm">{c.hint}</span>
            </li>
          ))}
          {!list.length && <li className="soft px-4 py-6">Nothing matches “{q}”.</li>}
        </ul>
      </motion.div>
    </motion.div>
  );
}
