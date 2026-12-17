"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/app/actions";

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
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <div className={`${inline ? "" : "mt-4 "}flex items-center gap-3`}>
        <button
          disabled={pending}
          className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-60"
        >
          {pending ? pendingLabel : submitLabel}
        </button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
