export const inputCls =
  "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-ink focus:ring-2 focus:ring-black/10";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-ink">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-5 ${className}`}>{children}</div>;
}

const STAGE_STYLE: Record<string, string> = {
  new: "bg-ink text-white",
  contacted: "bg-black/10 text-ink",
  qualified: "bg-black/20 text-ink",
  proposal: "bg-black/30 text-ink",
  won: "bg-green-100 text-green-800",
  lost: "bg-red-50 text-red-700",
};

export function StagePill({ stage, label }: { stage: string; label: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_STYLE[stage] ?? "bg-black/5"}`}>{label}</span>;
}

export function fmtDate(d: string | Date) {
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
