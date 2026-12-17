"use client";

import { useEffect, useState } from "react";

export interface FlowStep {
  title: string;
  /** Short tag shown in the step list, e.g. "High impact" */
  tag?: string;
  done?: boolean;
  body: React.ReactNode;
}

/** Shows results one step at a time, with progress, so a long plan doesn't land as one wall of text. */
export default function StepFlow({ id, steps, startAt = 0 }: { id: string; steps: FlowStep[]; startAt?: number }) {
  const key = `flow:${id}`;
  const [i, setI] = useState(startAt);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(key));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the reader's place after load
    if (Number.isInteger(saved) && saved > 0 && saved < steps.length) setI(saved);
  }, [key, steps.length]);
  const go = (n: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, n));
    setI(next);
    window.localStorage.setItem(key, String(next));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const doneCount = steps.filter((s) => s.done).length;
  const trackable = steps.filter((s) => s.done !== undefined).length;

  if (all)
    return (
      <div className="mt-6">
        <button onClick={() => setAll(false)} className="text-sm text-muted underline">Back to step by step</button>
        <div className="mt-4 space-y-8">
          {steps.map((s, n) => (
            <section key={n}>
              <h2 className="text-2xl font-bold lowercase tracking-tight">{s.title}</h2>
              <div className="mt-3">{s.body}</div>
            </section>
          ))}
        </div>
      </div>
    );

  const s = steps[i];
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[220px_1fr]">
      <nav className="hidden md:block">
        {trackable > 0 && (
          <div className="mb-4">
            <div className="text-xs font-semibold uppercase text-muted">{doneCount} of {trackable} done</div>
            <div className="mt-1 h-1.5 rounded-full bg-black/10"><div className="h-1.5 rounded-full bg-ink transition-all" style={{ width: `${(doneCount / trackable) * 100}%` }} /></div>
          </div>
        )}
        <ol className="space-y-1 text-sm">
          {steps.map((t, n) => (
            <li key={n}>
              <button
                onClick={() => go(n)}
                className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left ${n === i ? "bg-ink text-white" : "hover:bg-black/[0.04]"}`}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${n === i ? "border-white" : t.done ? "border-ink bg-ink text-white" : "border-line"}`}>
                  {t.done ? "✓" : n + 1}
                </span>
                <span className="line-clamp-2">{t.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <button onClick={() => setAll(true)} className="mt-4 px-2 text-xs text-muted underline">Show everything on one page</button>
      </nav>

      <div>
        <div className="flex items-center gap-1.5">
          {steps.map((t, n) => (
            <button key={n} aria-label={`Step ${n + 1}`} onClick={() => go(n)} className={`h-1.5 flex-1 rounded-full ${n === i ? "bg-ink" : t.done ? "bg-ink/50" : "bg-black/10"}`} />
          ))}
        </div>
        <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">
          Step {i + 1} of {steps.length}{s.tag ? ` · ${s.tag}` : ""}
        </div>
        <h2 className="mt-1 text-3xl font-bold lowercase tracking-tight">{s.title}</h2>
        <div className="mt-4">{s.body}</div>
        <div className="mt-8 flex items-center justify-between border-t border-line pt-4">
          <button onClick={() => go(i - 1)} disabled={i === 0} className="rounded-full border border-line px-5 py-2 text-sm disabled:opacity-30">← Back</button>
          {i < steps.length - 1 ? (
            <button onClick={() => go(i + 1)} className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">Next: {steps[i + 1].title.length > 32 ? `${steps[i + 1].title.slice(0, 30)}…` : steps[i + 1].title} →</button>
          ) : (
            <span className="text-sm text-muted">That&apos;s everything.</span>
          )}
        </div>
      </div>
    </div>
  );
}
