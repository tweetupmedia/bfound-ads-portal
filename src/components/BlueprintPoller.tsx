"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refreshes the page every few seconds until the blueprint is no longer generating. */
export default function BlueprintPoller({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/blueprint/${id}`, { cache: "no-store" });
        const { status } = await r.json();
        if (status !== "generating") {
          clearInterval(t);
          router.refresh();
        }
      } catch {}
    }, 5000);
    return () => clearInterval(t);
  }, [id, router]);
  return null;
}
