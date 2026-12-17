import Link from "next/link";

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

/** Grey placeholder shapes shown while a page loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-black/[0.06] ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="mt-6 h-64" />
    </div>
  );
}

/** A page or section with nothing in it yet: one sentence and one button. */
export function EmptyState({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-10 text-center">
      <div className="text-lg font-semibold lowercase">{title}</div>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{text}</p>
      {href && cta && (
        <Link href={href} className="mt-4 inline-block rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">{cta}</Link>
      )}
    </div>
  );
}

/** A small ring that fills as steps are done. */
export function ProgressRing({ done, total, size = 64 }: { done: number; total: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = total ? done / total : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={6} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e1e1e" strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-bold">{Math.round(pct * 100)}%</div>
    </div>
  );
}
