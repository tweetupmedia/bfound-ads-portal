"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RegenerateButton({ id, adminKey, label = "Regenerate blueprint" }: { id: string; adminKey: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await fetch(`/api/blueprint/${id}`, { method: "POST", headers: { "x-admin-key": adminKey } });
            const body = await r.json();
            if (!r.ok) setError(body.error ?? "Failed");
            router.refresh();
          } finally {
            setBusy(false);
          }
        }}
        className="rounded-full border border-ink px-4 py-1.5 text-sm font-medium text-ink hover:bg-ink hover:text-white disabled:opacity-50"
      >
        {busy ? "Working... (1-3 min)" : label}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
