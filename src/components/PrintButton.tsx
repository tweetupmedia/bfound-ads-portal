"use client";

export default function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full border border-line px-4 py-1.5 text-sm hover:border-ink print:hidden">
      {label}
    </button>
  );
}
