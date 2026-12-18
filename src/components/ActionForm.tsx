"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/app/app/actions";

/** Messages shown in turn while a long Claude job runs, so a 1-2 minute wait doesn't look stuck. */
const LONG_JOB_STAGES = ["Reading your data…", "Thinking it through…", "Writing it up…", "Checking the details…", "Almost there…"];

export function Waiting({ label, long }: { label: string; long: boolean }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!long) return <span className="text-sm text-muted">{label}</span>;
  const stage = LONG_JOB_STAGES[Math.min(LONG_JOB_STAGES.length - 1, Math.floor(secs / 15))];
  return (
    <span className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-ink border-t-transparent" />
      {stage} <span className="tabular-nums">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
      <span className="hidden sm:inline">· you can keep this tab open and wait</span>
    </span>
  );
}

/** A form bound to a server action that shows its error or success message. */
export default function ActionForm({
  action,
  children,
  submitLabel,
  className = "",
  resetOnSuccess = false,
  pendingLabel = "Saving...",
  inline = false,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  submitLabel: string;
  className?: string;
  resetOnSuccess?: boolean;
  pendingLabel?: string;
  /** No top margin, for a row of buttons */
  inline?: boolean;
}) {
  // The "nice work" moment is shown by <CelebrateHost> in the layout, so it survives this form
  // disappearing in the same refresh (e.g. "Apply" is replaced by the applied result).
  const [state, formAction, pending] = useActionState(async (s: ActionState, f: FormData) => {
    const r = await action(s, f);
    if (r?.celebrate) window.dispatchEvent(new CustomEvent("celebrate", { detail: r.celebrate }));
    return r;
  }, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  // Claude jobs say how long they take in their label ("about a minute", "1-2 minutes").
  const long = /minute/i.test(pendingLabel);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <div className={`${inline ? "" : "mt-4 "}flex flex-wrap items-center gap-3`}>
        <button
          disabled={pending}
          className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-60"
        >
          {pending ? (long ? "Working…" : pendingLabel) : submitLabel}
        </button>
        {pending && long && <Waiting label={pendingLabel} long />}
        {!pending && state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {!pending && state?.ok && !state.celebrate && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
