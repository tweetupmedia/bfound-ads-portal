import type { Metadata } from "next";
import IntakeWizard from "@/components/IntakeWizard";

export const metadata: Metadata = { title: "Campaign brief | befound ads" };

export default function StartPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <IntakeWizard />
    </div>
  );
}
