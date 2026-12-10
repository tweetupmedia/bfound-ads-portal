"use client";

import { useRef } from "react";

export default function StageSelect({
  action,
  stage,
  stages,
}: {
  action: (f: FormData) => Promise<void>;
  stage: string;
  stages: readonly { id: string; label: string }[];
}) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action}>
      <select
        name="stage"
        defaultValue={stage}
        aria-label="Stage"
        onChange={() => ref.current?.requestSubmit()}
        className="rounded-md border border-line bg-white px-2 py-1 text-xs"
      >
        {stages.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
    </form>
  );
}
