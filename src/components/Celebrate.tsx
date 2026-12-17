"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Celebrate as C } from "@/app/app/actions";

const PIECES = 18;

/** A short "nice work" moment after a fix is done: progress, the score going up, and the next step. */
export default function Celebrate({ c, onClose }: { c: C; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 7000);
    return () => clearTimeout(t);
  }, [onClose]);
  const all = c.total > 0 && c.done >= c.total;
  const left = c.total - c.done;
  // Rendered on <body>: the button that triggered it may sit in a section that just collapsed.
  return createPortal(
    <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div className="celebrate-pop relative w-full max-w-md overflow-visible rounded-2xl bg-ink px-5 py-4 text-white shadow-2xl">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-0">
          {Array.from({ length: PIECES }, (_, i) => (
            <span
              key={i}
              className="confetti"
              style={{
                ["--x" as string]: `${Math.cos((i / PIECES) * Math.PI * 2) * (70 + (i % 3) * 30)}px`,
                ["--y" as string]: `${-60 - (i % 4) * 25}px`,
                ["--r" as string]: `${i * 47}deg`,
                background: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#9ca3af" : "#facc15",
                animationDelay: `${(i % 5) * 30}ms`,
              }}
            />
          ))}
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-bold lowercase">{all ? `all ${c.total} done. brilliant.` : `nice. ${c.done} down, ${left} to go.`}</div>
            <div className="mt-0.5 text-sm text-white/75">
              {c.scoreTo > c.scoreFrom ? (
                <>Health score {c.scoreFrom} → <b className="text-white">{c.scoreTo}</b> (estimate until the next plan re-measures it)</>
              ) : (
                <>Progress saved.</>
              )}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-white/60 hover:text-white">✕</button>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-white/20">
          <div className="h-1.5 rounded-full bg-white transition-all duration-700" style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
        </div>
        {!all && c.next && (
          <button
            onClick={() => {
              window.dispatchEvent(new CustomEvent("flow:next-open"));
              onClose();
            }}
            className="mt-3 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-ink"
          >
            Next: {c.next.length > 40 ? `${c.next.slice(0, 38)}…` : c.next} →
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Listens for "celebrate" events from any form on the page and shows the moment. Mounted once in the layout. */
export function CelebrateHost() {
  const [c, setC] = useState<C | null>(null);
  const close = useCallback(() => setC(null), []);
  useEffect(() => {
    const on = (e: Event) => setC((e as CustomEvent<C>).detail);
    window.addEventListener("celebrate", on);
    return () => window.removeEventListener("celebrate", on);
  }, []);
  return c ? <Celebrate key={`${c.done}-${c.scoreTo}`} c={c} onClose={close} /> : null;
}
