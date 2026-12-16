import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import IntakeWizard from "@/components/IntakeWizard";

export const metadata: Metadata = { title: "Strategy brief | befound ads" };

async function Gate() {
  await requireUser();
  return <IntakeWizard />;
}

// The brief that drives the campaign strategy. Team only.
export default function StartPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <Suspense fallback={<div className="text-muted">Loading…</div>}>
        <Gate />
      </Suspense>
    </div>
  );
}
