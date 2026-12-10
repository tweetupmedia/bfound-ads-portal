"use client";

import { useState } from "react";

export default function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="rounded-full border border-line px-3 py-0.5 text-xs text-muted hover:border-ink hover:text-ink"
    >
      {done ? "Copied" : label}
    </button>
  );
}
